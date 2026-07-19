import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ContentStatus, SocialPlatform, SystemRole } from '@prisma/client';
import { PublisherRegistry } from './publisher.registry';
import { SOCIAL_PUBLISH_QUEUE } from './social-publishing.constants';
import { SocialPublishingService } from './social-publishing.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG = '00000000-0000-0000-0000-000000000001';
const BRAND = '00000000-0000-0000-0000-000000000002';
const ACCOUNT = '00000000-0000-0000-0000-000000000003';
const POST = '00000000-0000-0000-0000-000000000004';

const actor = (roles: SystemRole[]): AuthenticatedUser => ({
  id: '00000000-0000-0000-0000-0000000000aa',
  organizationId: ORG,
  email: 'a@x.com',
  roles,
  permissions: [],
});

const makePrisma = () => ({
  $transaction: jest.fn(),
  brand: { findFirst: jest.fn() },
  socialAccount: { findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn(), upsert: jest.fn() },
  contentPost: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  contentPostAttempt: { create: jest.fn() },
  contentGeneration: { findFirst: jest.fn() },
  oAuthState: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  socialWebhookEvent: { create: jest.fn() },
});

const makeQueue = () => ({
  add: jest.fn().mockResolvedValue({ id: 'job-1' }),
  getJob: jest.fn(),
});

const publisher = {
  platform: SocialPlatform.X,
  startOAuth: jest.fn().mockResolvedValue({ url: 'https://twitter.com/auth', state: 'abc' }),
  exchangeCode: jest.fn().mockResolvedValue({
    accessToken: 'tok',
    refreshToken: 'rt',
    expiresAt: null,
    scopes: ['tweet.write'],
    externalId: 'ext-1',
    handle: '@acme',
  }),
  publish: jest.fn(),
  verifyWebhook: jest.fn(),
};

const registry = { get: jest.fn().mockReturnValue(publisher) } as unknown as PublisherRegistry;

describe('SocialPublishingService', () => {
  let service: SocialPublishingService;
  let prisma: ReturnType<typeof makePrisma>;
  let queue: ReturnType<typeof makeQueue>;

  beforeEach(async () => {
    prisma = makePrisma();
    queue = makeQueue();
    jest.clearAllMocks();

    const mod = await Test.createTestingModule({
      providers: [
        SocialPublishingService,
        { provide: PrismaService, useValue: prisma },
        { provide: PublisherRegistry, useValue: registry },
        { provide: getQueueToken(SOCIAL_PUBLISH_QUEUE), useValue: queue },
      ],
    }).compile();
    service = mod.get(SocialPublishingService);
  });

  // ---------- OAUTH ----------
  describe('startConnect', () => {
    it('rejects viewer', async () => {
      await expect(
        service.startConnect(
          { platform: SocialPlatform.X, brandId: BRAND, redirectUri: 'https://app/cb' },
          actor([SystemRole.VIEWER]),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('persists state + returns provider url', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      const out = await service.startConnect(
        { platform: SocialPlatform.X, brandId: BRAND, redirectUri: 'https://app/cb' },
        actor([SystemRole.EDITOR]),
      );
      expect(out.url).toContain('twitter.com');
      expect(prisma.oAuthState.create).toHaveBeenCalled();
    });
  });

  describe('completeConnect', () => {
    it('rejects expired state', async () => {
      prisma.oAuthState.findUnique.mockResolvedValue({
        id: 'os1',
        state: 's',
        platform: SocialPlatform.X,
        redirectUri: 'r',
        brandId: BRAND,
        expiresAt: new Date(Date.now() - 1000),
        usedAt: null,
      });
      await expect(service.completeConnect('code', 's')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('exchanges code, upserts SocialAccount', async () => {
      prisma.oAuthState.findUnique.mockResolvedValue({
        id: 'os1',
        state: 's',
        platform: SocialPlatform.X,
        redirectUri: 'r',
        brandId: BRAND,
        expiresAt: new Date(Date.now() + 60_000),
        usedAt: null,
      });
      prisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          oAuthState: { update: jest.fn() },
          socialAccount: {
            upsert: jest.fn().mockResolvedValue({
              id: ACCOUNT,
              platform: SocialPlatform.X,
              handle: '@acme',
              externalId: 'ext-1',
            }),
          },
        }),
      );
      const out = await service.completeConnect('code', 's');
      expect(out.handle).toBe('@acme');
    });
  });

  // ---------- CREATE POST ----------
  describe('createPost', () => {
    it('rejects when account belongs to other brand', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.socialAccount.findFirst.mockResolvedValue(null);
      await expect(
        service.createPost(
          BRAND,
          { socialAccountId: ACCOUNT, caption: 'hi' },
          actor([SystemRole.EDITOR]),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects when no caption or media', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.socialAccount.findFirst.mockResolvedValue({ id: ACCOUNT, platform: SocialPlatform.X });
      await expect(
        service.createPost(BRAND, { socialAccountId: ACCOUNT }, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('creates SCHEDULED when scheduledAt future, enqueues delayed', async () => {
      const future = new Date(Date.now() + 60_000);
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.socialAccount.findFirst.mockResolvedValue({ id: ACCOUNT, platform: SocialPlatform.X });
      prisma.contentPost.create.mockResolvedValue({
        id: POST,
        brandId: BRAND,
        socialAccountId: ACCOUNT,
        status: ContentStatus.SCHEDULED,
        caption: 'hi',
        hashtags: [],
        mediaUrls: [],
        scheduledAt: future,
        publishedAt: null,
        externalPostId: null,
        externalPostUrl: null,
        attempts: 0,
        errorMessage: null,
        createdAt: new Date(),
      });
      prisma.contentPost.update.mockResolvedValue({});

      const out = await service.createPost(
        BRAND,
        { socialAccountId: ACCOUNT, caption: 'hi', scheduledAt: future.toISOString() },
        actor([SystemRole.EDITOR]),
      );
      expect(out.status).toBe(ContentStatus.SCHEDULED);
      expect(queue.add).toHaveBeenCalledWith(
        'publish',
        expect.objectContaining({ contentPostId: POST }),
        expect.objectContaining({ delay: expect.any(Number), attempts: 5 }),
      );
    });

    it('creates PUBLISHING when no scheduledAt, enqueues immediate', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.socialAccount.findFirst.mockResolvedValue({ id: ACCOUNT, platform: SocialPlatform.X });
      prisma.contentPost.create.mockResolvedValue({
        id: POST,
        brandId: BRAND,
        socialAccountId: ACCOUNT,
        status: ContentStatus.PUBLISHING,
        caption: 'hi',
        hashtags: [],
        mediaUrls: [],
        scheduledAt: null,
        publishedAt: null,
        externalPostId: null,
        externalPostUrl: null,
        attempts: 0,
        errorMessage: null,
        createdAt: new Date(),
      });
      prisma.contentPost.update.mockResolvedValue({});
      const out = await service.createPost(
        BRAND,
        { socialAccountId: ACCOUNT, caption: 'hi' },
        actor([SystemRole.EDITOR]),
      );
      expect(out.status).toBe(ContentStatus.PUBLISHING);
      expect(queue.add).toHaveBeenCalledWith(
        'publish',
        expect.objectContaining({ contentPostId: POST }),
        expect.objectContaining({ delay: 0 }),
      );
    });
  });

  describe('retry', () => {
    it('rejects retry on already published post', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.contentPost.findFirst.mockResolvedValue({
        id: POST,
        status: ContentStatus.PUBLISHED,
        queueJobId: null,
      });
      await expect(service.retry(BRAND, POST, actor([SystemRole.EDITOR]))).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('cancels prior job + enqueues new', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.contentPost.findFirst.mockResolvedValue({
        id: POST,
        status: ContentStatus.FAILED,
        queueJobId: 'old-1',
      });
      const oldJob = { remove: jest.fn() };
      queue.getJob.mockResolvedValue(oldJob);
      prisma.contentPost.update.mockResolvedValue({
        id: POST,
        brandId: BRAND,
        socialAccountId: ACCOUNT,
        status: ContentStatus.PUBLISHING,
        caption: 'x',
        hashtags: [],
        mediaUrls: [],
        scheduledAt: null,
        publishedAt: null,
        externalPostId: null,
        externalPostUrl: null,
        attempts: 0,
        errorMessage: null,
        createdAt: new Date(),
      });
      await service.retry(BRAND, POST, actor([SystemRole.EDITOR]));
      expect(oldJob.remove).toHaveBeenCalled();
      expect(queue.add).toHaveBeenCalled();
    });
  });

  describe('cancel', () => {
    it('404 when missing', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.contentPost.findFirst.mockResolvedValue(null);
      await expect(service.cancel(BRAND, POST, actor([SystemRole.EDITOR]))).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('blocks cancel on PUBLISHED', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.contentPost.findFirst.mockResolvedValue({
        id: POST,
        status: ContentStatus.PUBLISHED,
        queueJobId: null,
      });
      await expect(service.cancel(BRAND, POST, actor([SystemRole.EDITOR]))).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  // ---------- WORKER HOOKS ----------
  describe('markPublished', () => {
    it('writes external id + attempt log', async () => {
      prisma.$transaction.mockResolvedValue([]);
      await service.markPublished(POST, {
        externalPostId: 'ext-1',
        externalPostUrl: 'https://x.com/1',
        durationMs: 123,
      });
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  describe('recordWebhook', () => {
    it('marks invalid when signature fails', async () => {
      await service.recordWebhook(SocialPlatform.FACEBOOK, {
        eventType: 'feed',
        externalEventId: 'e1',
        externalPostId: null,
        signatureValid: false,
        outcome: 'OTHER',
        payload: { x: 1 },
      });
      expect(prisma.socialWebhookEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'INVALID', signatureValid: false }),
        }),
      );
    });
  });
});
