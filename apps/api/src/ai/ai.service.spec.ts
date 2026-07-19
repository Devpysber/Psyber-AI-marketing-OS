import { Test } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  AiKind,
  AiProvider as P,
  AiStatus,
  SystemRole,
} from '@prisma/client';
import { AIService } from './ai.service';
import { AIProviderRegistry } from './ai-provider.registry';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG = '00000000-0000-0000-0000-000000000001';
const BRAND = '00000000-0000-0000-0000-000000000002';
const GEN = '00000000-0000-0000-0000-000000000003';

const actor: AuthenticatedUser = {
  id: '00000000-0000-0000-0000-0000000000aa',
  organizationId: ORG,
  email: 'a@x.com',
  roles: [SystemRole.EDITOR],
  permissions: [],
};

const makePrisma = () => ({
  brand: { findFirst: jest.fn() },
  aiGeneration: { create: jest.fn(), update: jest.fn(), findFirst: jest.fn() },
});

const mkProvider = () => ({
  key: P.OPENAI,
  supports: jest.fn().mockReturnValue(true),
  generateText: jest.fn(),
  generateImage: jest.fn(),
  generateVideo: jest.fn(),
});

describe('AIService', () => {
  let service: AIService;
  let prisma: ReturnType<typeof makePrisma>;
  let providerImpl: ReturnType<typeof mkProvider>;
  let registry: AIProviderRegistry;

  beforeEach(async () => {
    prisma = makePrisma();
    providerImpl = mkProvider();
    registry = {
      get: jest.fn().mockReturnValue(providerImpl),
      getForKind: jest.fn().mockReturnValue(providerImpl),
      list: jest.fn().mockReturnValue([
        { key: P.OPENAI, kinds: [AiKind.TEXT, AiKind.IMAGE] },
      ]),
    } as never;

    const mod = await Test.createTestingModule({
      providers: [
        AIService,
        { provide: PrismaService, useValue: prisma },
        { provide: AIProviderRegistry, useValue: registry },
      ],
    }).compile();
    service = mod.get(AIService);
  });

  const baseRow = {
    id: GEN,
    provider: P.OPENAI,
    model: 'gpt-4o-mini',
    kind: AiKind.TEXT,
    status: AiStatus.RUNNING,
    result: null,
    tokensInput: null,
    tokensOutput: null,
    costCents: null,
    durationMs: null,
    errorMessage: null,
    createdAt: new Date(),
  };

  it('listProviders returns registry data', () => {
    expect(service.listProviders()).toEqual([
      { key: P.OPENAI, kinds: [AiKind.TEXT, AiKind.IMAGE] },
    ]);
  });

  describe('generateText', () => {
    it('404 when brand missing', async () => {
      prisma.brand.findFirst.mockResolvedValue(null);
      await expect(
        service.generateText(
          BRAND,
          { provider: P.OPENAI, model: 'gpt-4o-mini', prompt: 'hi' },
          actor,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('runs provider, persists SUCCEEDED with usage', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.aiGeneration.create.mockResolvedValue(baseRow);
      prisma.aiGeneration.update.mockResolvedValue({
        ...baseRow,
        status: AiStatus.SUCCEEDED,
        result: { text: 'hello' },
        tokensInput: 5,
        tokensOutput: 3,
      });
      providerImpl.generateText.mockResolvedValue({
        text: 'hello',
        finishReason: 'stop',
        tokensInput: 5,
        tokensOutput: 3,
        costCents: null,
      });

      const out = await service.generateText(
        BRAND,
        { provider: P.OPENAI, model: 'gpt-4o-mini', prompt: 'hi', maxTokens: 100 },
        actor,
      );

      expect(providerImpl.generateText).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'gpt-4o-mini', prompt: 'hi', maxTokens: 100 }),
      );
      expect(prisma.aiGeneration.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: GEN },
          data: expect.objectContaining({
            status: AiStatus.SUCCEEDED,
            tokensInput: 5,
            tokensOutput: 3,
            durationMs: expect.any(Number),
          }),
        }),
      );
      expect(out.status).toBe(AiStatus.SUCCEEDED);
    });

    it('marks FAILED + rethrows on provider error', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.aiGeneration.create.mockResolvedValue(baseRow);
      prisma.aiGeneration.update.mockResolvedValue({});
      providerImpl.generateText.mockRejectedValue(new Error('rate limit'));

      await expect(
        service.generateText(
          BRAND,
          { provider: P.OPENAI, model: 'gpt-4o-mini', prompt: 'hi' },
          actor,
        ),
      ).rejects.toThrow('rate limit');

      expect(prisma.aiGeneration.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AiStatus.FAILED,
            errorMessage: 'rate limit',
          }),
        }),
      );
    });

    it('throws BadRequest when provider does not support kind', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      (registry.getForKind as jest.Mock).mockImplementation(() => {
        throw new BadRequestException('unsupported');
      });
      await expect(
        service.generateText(
          BRAND,
          { provider: P.ANTHROPIC, model: 'claude-opus-4-7', prompt: 'hi' },
          actor,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('generateImage', () => {
    it('routes to provider.generateImage', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.aiGeneration.create.mockResolvedValue({ ...baseRow, kind: AiKind.IMAGE });
      prisma.aiGeneration.update.mockResolvedValue({
        ...baseRow,
        status: AiStatus.SUCCEEDED,
        kind: AiKind.IMAGE,
      });
      providerImpl.generateImage.mockResolvedValue({
        images: [{ url: 'https://img/x.png', mimeType: 'image/png' }],
        tokensInput: null,
        tokensOutput: null,
        costCents: null,
      });
      await service.generateImage(
        BRAND,
        { provider: P.OPENAI, model: 'gpt-image-1', prompt: 'cat', count: 1 },
        actor,
      );
      expect(providerImpl.generateImage).toHaveBeenCalled();
    });
  });

  describe('generateVideo', () => {
    it('routes to provider.generateVideo', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.aiGeneration.create.mockResolvedValue({ ...baseRow, kind: AiKind.VIDEO });
      prisma.aiGeneration.update.mockResolvedValue({
        ...baseRow,
        kind: AiKind.VIDEO,
        status: AiStatus.SUCCEEDED,
      });
      providerImpl.generateVideo.mockResolvedValue({
        jobId: 'op-1',
        status: 'RUNNING',
        tokensInput: null,
        tokensOutput: null,
        costCents: null,
      });
      await service.generateVideo(
        BRAND,
        { provider: P.GOOGLE, model: 'veo-3.0-generate-001', prompt: 'cinema' },
        actor,
      );
      expect(providerImpl.generateVideo).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('404 when not found', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.aiGeneration.findFirst.mockResolvedValue(null);
      await expect(service.findOne(BRAND, GEN, actor)).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
