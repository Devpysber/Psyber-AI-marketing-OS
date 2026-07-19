import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  ContentStatus,
  type Prisma,
  type SocialPlatform,
  SystemRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { PublisherRegistry } from './publisher.registry';
import {
  PUBLISH_JOB,
  SOCIAL_PUBLISH_QUEUE,
  type PublishJobData,
} from './social-publishing.constants';
import type { StartConnectDto } from './dto/connect.dto';
import type { CreateSocialPostDto } from './dto/create-post.dto';
import type {
  ConnectedAccountDto,
  ConnectStartDto,
  SocialPostDto,
} from './dto/post-response.dto';

const OAUTH_TTL_MS = 10 * 60_000;
const MUTATE_ROLES = [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER, SystemRole.EDITOR];

@Injectable()
export class SocialPublishingService {
  private readonly logger = new Logger(SocialPublishingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: PublisherRegistry,
    @InjectQueue(SOCIAL_PUBLISH_QUEUE) private readonly queue: Queue<PublishJobData>,
  ) {}

  // ---------- OAuth ----------
  async startConnect(dto: StartConnectDto, actor: AuthenticatedUser): Promise<ConnectStartDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(dto.brandId, actor);
    const publisher = this.registry.get(dto.platform);
    const result = await publisher.startOAuth({
      organizationId: actor.organizationId,
      brandId: dto.brandId,
      userId: actor.id,
      redirectUri: dto.redirectUri,
    });

    await this.prisma.oAuthState.create({
      data: {
        state: result.state,
        organizationId: actor.organizationId,
        brandId: dto.brandId,
        platform: dto.platform,
        redirectUri: dto.redirectUri,
        userId: actor.id,
        expiresAt: new Date(Date.now() + OAUTH_TTL_MS),
      },
    });

    return { url: result.url, state: result.state };
  }

  async completeConnect(code: string, state: string): Promise<ConnectedAccountDto> {
    const record = await this.prisma.oAuthState.findUnique({ where: { state } });
    if (!record) throw new BadRequestException('invalid state');
    if (record.usedAt) throw new BadRequestException('state already used');
    if (record.expiresAt < new Date()) throw new BadRequestException('state expired');

    const publisher = this.registry.get(record.platform);
    const tokens = await publisher.exchangeCode({ code, redirectUri: record.redirectUri });

    const upserted = await this.prisma.$transaction(async (tx) => {
      await tx.oAuthState.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      return tx.socialAccount.upsert({
        where: {
          brandId_platform_externalId: {
            brandId: record.brandId,
            platform: record.platform,
            externalId: tokens.externalId,
          },
        },
        create: {
          brandId: record.brandId,
          platform: record.platform,
          externalId: tokens.externalId,
          handle: tokens.handle,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          tokenExpiresAt: tokens.expiresAt,
          scopes: tokens.scopes,
          metadata: (tokens.metadata ?? {}) as Prisma.InputJsonValue,
        },
        update: {
          handle: tokens.handle,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          tokenExpiresAt: tokens.expiresAt,
          scopes: tokens.scopes,
          metadata: (tokens.metadata ?? {}) as Prisma.InputJsonValue,
          deletedAt: null,
        },
      });
    });

    return {
      id: upserted.id,
      platform: upserted.platform,
      handle: upserted.handle,
      externalId: upserted.externalId,
    };
  }

  async listAccounts(brandId: string, actor: AuthenticatedUser): Promise<ConnectedAccountDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.socialAccount.findMany({
      where: { brandId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((a) => ({
      id: a.id,
      platform: a.platform,
      handle: a.handle,
      externalId: a.externalId,
    }));
  }

  async disconnectAccount(brandId: string, accountId: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const account = await this.prisma.socialAccount.findFirst({
      where: { id: accountId, brandId, deletedAt: null },
    });
    if (!account) throw new NotFoundException('account not found');
    await this.prisma.socialAccount.update({
      where: { id: accountId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- POSTS ----------
  async createPost(
    brandId: string,
    dto: CreateSocialPostDto,
    actor: AuthenticatedUser,
  ): Promise<SocialPostDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);

    const account = await this.prisma.socialAccount.findFirst({
      where: { id: dto.socialAccountId, brandId, deletedAt: null },
    });
    if (!account) throw new BadRequestException('socialAccountId invalid for brand');

    let caption = dto.caption ?? '';
    let hashtags = dto.hashtags ?? [];
    let mediaUrls = dto.mediaUrls ?? [];
    if (dto.contentGenerationId) {
      const gen = await this.prisma.contentGeneration.findFirst({
        where: { id: dto.contentGenerationId, brandId, deletedAt: null },
      });
      if (!gen) throw new BadRequestException('contentGenerationId invalid');
      if (!caption) caption = gen.body ?? gen.title ?? '';
      if (hashtags.length === 0) hashtags = gen.hashtags;
    }

    if (!caption && mediaUrls.length === 0) {
      throw new BadRequestException('caption or media required');
    }

    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('scheduledAt invalid');
    }

    const post = await this.prisma.contentPost.create({
      data: {
        brandId,
        socialAccountId: dto.socialAccountId,
        contentGenerationId: dto.contentGenerationId,
        status: scheduledAt ? ContentStatus.SCHEDULED : ContentStatus.PUBLISHING,
        caption,
        hashtags,
        mediaUrls,
        scheduledAt,
      },
    });

    await this.enqueue(post.id, brandId, actor.organizationId, scheduledAt);
    return this.toDto(post, account.platform);
  }

  async publishNow(brandId: string, postId: string, actor: AuthenticatedUser): Promise<SocialPostDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const post = await this.loadPost(brandId, postId);
    if (post.status === ContentStatus.PUBLISHED) throw new BadRequestException('already published');

    await this.cancelExistingJob(post.queueJobId);
    const updated = await this.prisma.contentPost.update({
      where: { id: postId },
      data: { status: ContentStatus.PUBLISHING, scheduledAt: null },
    });
    await this.enqueue(updated.id, brandId, actor.organizationId, null);
    return this.toDto(updated);
  }

  async retry(brandId: string, postId: string, actor: AuthenticatedUser): Promise<SocialPostDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const post = await this.loadPost(brandId, postId);
    if (post.status === ContentStatus.PUBLISHED) {
      throw new BadRequestException('cannot retry published post');
    }
    await this.cancelExistingJob(post.queueJobId);
    const updated = await this.prisma.contentPost.update({
      where: { id: postId },
      data: { status: ContentStatus.PUBLISHING, errorMessage: null },
    });
    await this.enqueue(updated.id, brandId, actor.organizationId, null);
    return this.toDto(updated);
  }

  async cancel(brandId: string, postId: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const post = await this.loadPost(brandId, postId);
    if (post.status === ContentStatus.PUBLISHED) {
      throw new BadRequestException('cannot cancel published post');
    }
    await this.cancelExistingJob(post.queueJobId);
    await this.prisma.contentPost.update({
      where: { id: postId },
      data: { status: ContentStatus.ARCHIVED, deletedAt: new Date() },
    });
  }

  async list(brandId: string, actor: AuthenticatedUser, status?: ContentStatus): Promise<SocialPostDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.contentPost.findMany({
      where: { brandId, status, deletedAt: null },
      include: { socialAccount: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => this.toDto(r, r.socialAccount?.platform ?? null));
  }

  // ---------- Worker hooks ----------
  async loadPostForJob(postId: string) {
    return this.prisma.contentPost.findFirst({
      where: { id: postId, deletedAt: null },
      include: { socialAccount: true },
    });
  }

  async markPublishing(postId: string, attempt: number, queueJobId?: string): Promise<void> {
    await this.prisma.contentPost.update({
      where: { id: postId },
      data: {
        status: ContentStatus.PUBLISHING,
        attempts: attempt,
        lastAttemptAt: new Date(),
        queueJobId: queueJobId ?? undefined,
      },
    });
  }

  async markPublished(
    postId: string,
    args: { externalPostId: string; externalPostUrl: string | null; durationMs: number },
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.contentPost.update({
        where: { id: postId },
        data: {
          status: ContentStatus.PUBLISHED,
          externalPostId: args.externalPostId,
          externalPostUrl: args.externalPostUrl,
          publishedAt: new Date(),
          errorMessage: null,
        },
      }),
      this.prisma.contentPostAttempt.create({
        data: {
          contentPostId: postId,
          attempt: 0,
          succeeded: true,
          durationMs: args.durationMs,
        },
      }),
    ]);
  }

  async markFailed(
    postId: string,
    args: { message: string; attempt: number; durationMs: number; permanent: boolean },
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.contentPost.update({
        where: { id: postId },
        data: {
          status: args.permanent ? ContentStatus.FAILED : ContentStatus.SCHEDULED,
          errorMessage: args.message.slice(0, 2000),
        },
      }),
      this.prisma.contentPostAttempt.create({
        data: {
          contentPostId: postId,
          attempt: args.attempt,
          succeeded: false,
          errorMessage: args.message.slice(0, 2000),
          durationMs: args.durationMs,
        },
      }),
    ]);
  }

  // ---------- Webhook ----------
  async recordWebhook(
    platform: SocialPlatform,
    args: {
      eventType: string;
      externalEventId: string | null;
      externalPostId: string | null;
      signatureValid: boolean;
      outcome: 'PUBLISHED' | 'FAILED' | 'OTHER';
      payload: unknown;
    },
  ): Promise<void> {
    let contentPostId: string | null = null;
    let organizationId: string | null = null;
    let brandId: string | null = null;

    if (args.externalPostId) {
      const post = await this.prisma.contentPost.findFirst({
        where: { externalPostId: args.externalPostId },
        include: { brand: true },
      });
      if (post) {
        contentPostId = post.id;
        brandId = post.brandId;
        organizationId = post.brand.organizationId;
        if (args.outcome === 'FAILED' && args.signatureValid) {
          await this.prisma.contentPost.update({
            where: { id: post.id },
            data: { status: ContentStatus.FAILED, errorMessage: `webhook reported failure: ${args.eventType}` },
          });
        }
      }
    }

    await this.prisma.socialWebhookEvent.create({
      data: {
        platform,
        contentPostId,
        organizationId,
        brandId,
        externalEventId: args.externalEventId,
        eventType: args.eventType,
        signatureValid: args.signatureValid,
        status: args.signatureValid ? 'PROCESSED' : 'INVALID',
        payload: (args.payload ?? {}) as Prisma.InputJsonValue,
        processedAt: new Date(),
      },
    });
  }

  // ---------- helpers ----------
  private async loadBrand(brandId: string, actor: AuthenticatedUser) {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!brand) throw new NotFoundException('brand not found');
    return brand;
  }

  private async loadPost(brandId: string, postId: string) {
    const post = await this.prisma.contentPost.findFirst({
      where: { id: postId, brandId, deletedAt: null },
    });
    if (!post) throw new NotFoundException('post not found');
    return post;
  }

  private async enqueue(
    postId: string,
    brandId: string,
    organizationId: string,
    scheduledAt: Date | null,
  ): Promise<void> {
    const delay = scheduledAt ? Math.max(0, scheduledAt.getTime() - Date.now()) : 0;
    const job = await this.queue.add(
      PUBLISH_JOB,
      { contentPostId: postId, brandId, organizationId },
      {
        delay,
        attempts: 5,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 1000 },
      },
    );
    await this.prisma.contentPost.update({
      where: { id: postId },
      data: { queueJobId: job.id ?? null },
    });
  }

  private async cancelExistingJob(queueJobId: string | null): Promise<void> {
    if (!queueJobId) return;
    try {
      const job = await this.queue.getJob(queueJobId);
      await job?.remove();
    } catch (err) {
      this.logger.warn(`cancel previous job ${queueJobId} failed: ${(err as Error).message}`);
    }
  }

  private assertRole(actor: AuthenticatedUser, allowed: SystemRole[]): void {
    if (!actor.roles.some((r) => allowed.includes(r))) {
      throw new ForbiddenException(`requires one of: ${allowed.join(', ')}`);
    }
  }

  private toDto(post: {
    id: string;
    brandId: string;
    socialAccountId: string | null;
    status: ContentStatus;
    caption: string | null;
    hashtags: string[];
    mediaUrls: string[];
    scheduledAt: Date | null;
    publishedAt: Date | null;
    externalPostId: string | null;
    externalPostUrl: string | null;
    attempts: number;
    errorMessage: string | null;
    createdAt: Date;
  }, platform: SocialPlatform | null = null): SocialPostDto {
    return {
      id: post.id,
      brandId: post.brandId,
      socialAccountId: post.socialAccountId,
      platform,
      status: post.status,
      caption: post.caption,
      hashtags: post.hashtags,
      mediaUrls: post.mediaUrls,
      scheduledAt: post.scheduledAt,
      publishedAt: post.publishedAt,
      externalPostId: post.externalPostId,
      externalPostUrl: post.externalPostUrl,
      attempts: post.attempts,
      errorMessage: post.errorMessage,
      createdAt: post.createdAt,
    };
  }
}
