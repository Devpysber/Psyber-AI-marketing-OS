import { Test } from '@nestjs/testing';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  AiKind,
  AiProvider,
  ContentChannel,
  ContentGenerationStatus,
  SystemRole,
} from '@prisma/client';
import { ContentService } from './content.service';
import { ContentComposer } from './content-composer';
import { BrandContextLoader } from './brand-context.loader';
import { AIService } from '../ai/ai.service';
import { AIProviderRegistry } from '../ai/ai-provider.registry';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG = '00000000-0000-0000-0000-000000000001';
const BRAND = '00000000-0000-0000-0000-000000000002';
const GEN = '00000000-0000-0000-0000-000000000003';
const TPL = '00000000-0000-0000-0000-000000000004';

const actor = (roles: SystemRole[]): AuthenticatedUser => ({
  id: '00000000-0000-0000-0000-0000000000aa',
  organizationId: ORG,
  email: 'a@x.com',
  roles,
  permissions: [],
});

const makePrisma = () => ({
  brand: { findFirst: jest.fn() },
  contentGeneration: { create: jest.fn(), update: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() },
  contentTemplate: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
});

describe('ContentService', () => {
  let service: ContentService;
  let prisma: ReturnType<typeof makePrisma>;
  const provider = { generateText: jest.fn() };
  const registry = {
    getForKind: jest.fn().mockReturnValue(provider),
  } as unknown as AIProviderRegistry;
  const composer = {
    compose: jest.fn().mockReturnValue({ systemPrompt: 'sys', userPrompt: 'user' }),
  } as unknown as ContentComposer;
  const loader = {
    load: jest.fn().mockResolvedValue({ name: 'Acme', domain: 'acme.com' }),
  } as unknown as BrandContextLoader;
  const ai = {} as AIService;

  beforeEach(async () => {
    prisma = makePrisma();
    provider.generateText.mockReset();
    (composer.compose as jest.Mock).mockClear();

    const mod = await Test.createTestingModule({
      providers: [
        ContentService,
        { provide: PrismaService, useValue: prisma },
        { provide: ContentComposer, useValue: composer },
        { provide: BrandContextLoader, useValue: loader },
        { provide: AIService, useValue: ai },
        { provide: AIProviderRegistry, useValue: registry },
      ],
    }).compile();
    service = mod.get(ContentService);
  });

  const baseRow = {
    id: GEN,
    brandId: BRAND,
    channel: ContentChannel.INSTAGRAM_POST,
    status: ContentGenerationStatus.GENERATING,
    title: null,
    body: null,
    variants: [],
    hashtags: [],
    provider: AiProvider.OPENAI,
    model: 'gpt-4o-mini',
    tokensInput: null,
    tokensOutput: null,
    durationMs: null,
    errorMessage: null,
    userPrompt: 'hype',
    templateId: null,
    createdAt: new Date(),
  };

  describe('generate', () => {
    it('rejects viewer', async () => {
      await expect(
        service.generate(
          BRAND,
          {
            channel: ContentChannel.INSTAGRAM_POST,
            provider: AiProvider.OPENAI,
            model: 'gpt-4o-mini',
            userPrompt: 'hype',
          },
          actor([SystemRole.VIEWER]),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('404 when brand missing', async () => {
      prisma.brand.findFirst.mockResolvedValue(null);
      await expect(
        service.generate(
          BRAND,
          {
            channel: ContentChannel.INSTAGRAM_POST,
            provider: AiProvider.OPENAI,
            model: 'gpt-4o-mini',
            userPrompt: 'hype',
          },
          actor([SystemRole.EDITOR]),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('composes prompt, calls provider, persists READY', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.contentGeneration.create.mockResolvedValue(baseRow);
      provider.generateText.mockResolvedValue({
        text: 'Big launch today! #acme #launch',
        finishReason: 'stop',
        tokensInput: 12,
        tokensOutput: 7,
        costCents: null,
      });
      prisma.contentGeneration.update.mockResolvedValue({
        ...baseRow,
        status: ContentGenerationStatus.READY,
        body: 'Big launch today! #acme #launch',
        hashtags: ['#acme', '#launch'],
        tokensInput: 12,
        tokensOutput: 7,
      });

      const out = await service.generate(
        BRAND,
        {
          channel: ContentChannel.INSTAGRAM_POST,
          provider: AiProvider.OPENAI,
          model: 'gpt-4o-mini',
          userPrompt: 'hype',
        },
        actor([SystemRole.EDITOR]),
      );

      expect(registry.getForKind).toHaveBeenCalledWith(AiProvider.OPENAI, AiKind.TEXT);
      expect(composer.compose).toHaveBeenCalled();
      expect(provider.generateText).toHaveBeenCalled();
      expect(out.status).toBe(ContentGenerationStatus.READY);
      expect(out.hashtags).toEqual(expect.arrayContaining(['#acme', '#launch']));
    });

    it('marks FAILED on provider error + rethrows', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.contentGeneration.create.mockResolvedValue(baseRow);
      provider.generateText.mockRejectedValue(new Error('boom'));
      prisma.contentGeneration.update.mockResolvedValue({});
      await expect(
        service.generate(
          BRAND,
          {
            channel: ContentChannel.INSTAGRAM_POST,
            provider: AiProvider.OPENAI,
            model: 'gpt-4o-mini',
            userPrompt: 'hype',
          },
          actor([SystemRole.EDITOR]),
        ),
      ).rejects.toThrow('boom');
      expect(prisma.contentGeneration.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: ContentGenerationStatus.FAILED,
            errorMessage: 'boom',
          }),
        }),
      );
    });
  });

  describe('parseChannelOutput', () => {
    it('EMAIL splits subject + body', () => {
      const out = service.parseChannelOutput(
        ContentChannel.EMAIL,
        'SUBJECT: Big news today\nBODY: Hello team, ship it.',
      );
      expect(out.title).toBe('Big news today');
      expect(out.body).toContain('Hello team');
    });

    it('BLOG picks H1 title', () => {
      const out = service.parseChannelOutput(
        ContentChannel.BLOG,
        '# How to ship fast\n\nIntro paragraph here.',
      );
      expect(out.title).toBe('How to ship fast');
    });

    it('AD_COPY extracts headline + body variants', () => {
      const out = service.parseChannelOutput(
        ContentChannel.AD_COPY,
        'Headline 1: Try Acme\nBody 1: Save hours weekly\nHeadline 2: Ship Faster\nBody 2: Marketing on autopilot',
      );
      expect(out.variants).toHaveLength(2);
    });

    it('INSTAGRAM caps hashtags by channel rule', () => {
      const tags = Array.from({ length: 40 }, (_, i) => `#tag${i}`).join(' ');
      const out = service.parseChannelOutput(ContentChannel.INSTAGRAM_POST, `caption ${tags}`);
      expect(out.hashtags.length).toBeLessThanOrEqual(30);
    });
  });

  describe('templates', () => {
    it('translates P2002 to ConflictException', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.contentTemplate.create.mockRejectedValue({ code: 'P2002' });
      await expect(
        service.createTemplate(
          BRAND,
          {
            name: 'Launch',
            channel: ContentChannel.INSTAGRAM_POST,
            promptTemplate: 'Write for {{BRAND_NAME}}',
          },
          actor([SystemRole.EDITOR]),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('listTemplates returns brand + org templates', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.contentTemplate.findMany.mockResolvedValue([
        {
          id: TPL,
          name: 'Launch',
          channel: ContentChannel.INSTAGRAM_POST,
          systemPrompt: null,
          promptTemplate: 'x',
          variables: [],
          isDefault: false,
          brandId: BRAND,
          createdAt: new Date(),
        },
      ]);
      const out = await service.listTemplates(BRAND, actor([SystemRole.VIEWER]));
      expect(out).toHaveLength(1);
    });
  });
});
