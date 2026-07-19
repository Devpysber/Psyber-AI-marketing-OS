import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AiKind,
  type ContentChannel,
  ContentGenerationStatus,
  type Prisma,
  SystemRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AIService } from '../ai/ai.service';
import { AIProviderRegistry } from '../ai/ai-provider.registry';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { BrandContextLoader } from './brand-context.loader';
import { CHANNEL_RULES } from './channel-rules';
import { ContentComposer } from './content-composer';
import type {
  CreateContentTemplateDto,
  UpdateContentTemplateDto,
} from './dto/content-template.dto';
import type {
  ContentGenerationDto,
  ContentTemplateDto,
} from './dto/content-response.dto';
import type { GenerateContentDto } from './dto/generate-content.dto';
import type { UpdateGenerationDto } from './dto/update-generation.dto';

const MUTATE_ROLES = [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER, SystemRole.EDITOR];

@Injectable()
export class ContentService {
  private readonly logger = new Logger(ContentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly composer: ContentComposer,
    private readonly contextLoader: BrandContextLoader,
    private readonly ai: AIService,
    private readonly registry: AIProviderRegistry,
  ) {}

  // ---------- GENERATE ----------
  async generate(
    brandId: string,
    dto: GenerateContentDto,
    actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    this.assertRole(actor, MUTATE_ROLES);
    const brand = await this.loadBrand(brandId, actor);

    const provider = this.registry.getForKind(dto.provider, AiKind.TEXT);
    const template = dto.templateId ? await this.loadTemplate(brandId, dto.templateId, actor) : null;
    const brandContext = await this.contextLoader.load(brand.id, brand.organizationId);

    const composed = this.composer.compose({
      brand: brandContext,
      channel: dto.channel,
      userPrompt: dto.userPrompt,
      template: template
        ? { systemPrompt: template.systemPrompt, promptTemplate: template.promptTemplate }
        : null,
      variables: dto.variables,
    });

    const row = await this.prisma.contentGeneration.create({
      data: {
        brandId: brand.id,
        organizationId: brand.organizationId,
        channel: dto.channel,
        status: ContentGenerationStatus.GENERATING,
        userPrompt: dto.userPrompt,
        composedPrompt: composed.userPrompt,
        templateId: template?.id ?? null,
        provider: dto.provider,
        model: dto.model,
        createdById: actor.id,
        metadata: { variables: dto.variables ?? {} } as Prisma.InputJsonValue,
      },
    });

    const startedAt = Date.now();
    try {
      const result = await provider.generateText({
        model: dto.model,
        prompt: composed.userPrompt,
        systemPrompt: composed.systemPrompt,
        maxTokens: dto.maxTokens,
        temperature: dto.temperature,
      });

      const parsed = this.parseChannelOutput(dto.channel, result.text);
      const updated = await this.prisma.contentGeneration.update({
        where: { id: row.id },
        data: {
          status: ContentGenerationStatus.READY,
          title: parsed.title,
          body: parsed.body,
          variants: parsed.variants as Prisma.InputJsonValue,
          hashtags: parsed.hashtags,
          tokensInput: result.tokensInput,
          tokensOutput: result.tokensOutput,
          costCents: result.costCents,
          durationMs: Date.now() - startedAt,
        },
      });
      return this.toGenerationDto(updated);
    } catch (err) {
      const msg = (err as Error).message;
      this.logger.warn(`content gen failed brand=${brand.id} channel=${dto.channel}: ${msg}`);
      await this.prisma.contentGeneration.update({
        where: { id: row.id },
        data: {
          status: ContentGenerationStatus.FAILED,
          errorMessage: msg.slice(0, 2000),
          durationMs: Date.now() - startedAt,
        },
      });
      throw err;
    }
  }

  async findOne(brandId: string, id: string, actor: AuthenticatedUser): Promise<ContentGenerationDto> {
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.contentGeneration.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('content not found');
    return this.toGenerationDto(row);
  }

  async list(
    brandId: string,
    actor: AuthenticatedUser,
    filter: { channel?: ContentChannel; status?: ContentGenerationStatus; take?: number },
  ): Promise<ContentGenerationDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.contentGeneration.findMany({
      where: {
        brandId,
        deletedAt: null,
        channel: filter.channel,
        status: filter.status,
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(filter.take ?? 50, 200),
    });
    return rows.map((r) => this.toGenerationDto(r));
  }

  async update(
    brandId: string,
    id: string,
    dto: UpdateGenerationDto,
    actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.contentGeneration.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('content not found');

    const updated = await this.prisma.contentGeneration.update({
      where: { id },
      data: {
        title: dto.title,
        body: dto.body,
        hashtags: dto.hashtags,
        status: dto.status,
      },
    });
    return this.toGenerationDto(updated);
  }

  async remove(brandId: string, id: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.contentGeneration.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('content not found');
    await this.prisma.contentGeneration.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- APPROVE ----------
  async approve(brandId: string, id: string, actor: AuthenticatedUser): Promise<ContentGenerationDto> {
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER]);
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.contentGeneration.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('content not found');
    if (row.status !== ContentGenerationStatus.READY && row.status !== ContentGenerationStatus.APPROVED) {
      throw new BadRequestException(`cannot approve content in ${row.status} state`);
    }
    const updated = await this.prisma.contentGeneration.update({
      where: { id },
      data: {
        status: ContentGenerationStatus.APPROVED,
        approvedAt: new Date(),
        approvedById: actor.id,
      },
    });
    return this.toGenerationDto(updated);
  }

  async unapprove(brandId: string, id: string, actor: AuthenticatedUser): Promise<ContentGenerationDto> {
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER]);
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.contentGeneration.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('content not found');
    if (row.status === ContentGenerationStatus.PUBLISHED) {
      throw new BadRequestException('cannot unapprove published content');
    }
    const updated = await this.prisma.contentGeneration.update({
      where: { id },
      data: {
        status: ContentGenerationStatus.READY,
        approvedAt: null,
        approvedById: null,
      },
    });
    return this.toGenerationDto(updated);
  }

  // ---------- SCHEDULE ----------
  async schedule(
    brandId: string,
    id: string,
    dto: { scheduledAt: string; socialAccountId?: string },
    actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.contentGeneration.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('content not found');
    if (
      row.status !== ContentGenerationStatus.APPROVED &&
      row.status !== ContentGenerationStatus.SCHEDULED &&
      row.status !== ContentGenerationStatus.READY
    ) {
      throw new BadRequestException(`cannot schedule content in ${row.status} state`);
    }
    const when = new Date(dto.scheduledAt);
    if (Number.isNaN(when.getTime()) || when.getTime() < Date.now()) {
      throw new BadRequestException('scheduledAt must be a future ISO timestamp');
    }
    const updated = await this.prisma.contentGeneration.update({
      where: { id },
      data: {
        status: ContentGenerationStatus.SCHEDULED,
        scheduledAt: when,
        socialAccountId: dto.socialAccountId,
      },
    });
    return this.toGenerationDto(updated);
  }

  async unschedule(brandId: string, id: string, actor: AuthenticatedUser): Promise<ContentGenerationDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.contentGeneration.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('content not found');
    if (row.status !== ContentGenerationStatus.SCHEDULED) {
      throw new BadRequestException('content is not scheduled');
    }
    const updated = await this.prisma.contentGeneration.update({
      where: { id },
      data: {
        status: ContentGenerationStatus.APPROVED,
        scheduledAt: null,
      },
    });
    return this.toGenerationDto(updated);
  }

  // ---------- TEMPLATES ----------
  async createTemplate(
    brandId: string,
    dto: CreateContentTemplateDto,
    actor: AuthenticatedUser,
  ): Promise<ContentTemplateDto> {
    this.assertRole(actor, MUTATE_ROLES);
    const brand = await this.loadBrand(brandId, actor);
    try {
      const t = await this.prisma.contentTemplate.create({
        data: {
          organizationId: brand.organizationId,
          brandId: brand.id,
          name: dto.name,
          channel: dto.channel,
          systemPrompt: dto.systemPrompt,
          promptTemplate: dto.promptTemplate,
          variables: (dto.variables ?? []) as Prisma.InputJsonValue,
          isDefault: dto.isDefault ?? false,
          createdById: actor.id,
        },
      });
      return this.toTemplateDto(t);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException('template name exists for this brand + channel');
      }
      throw err;
    }
  }

  async listTemplates(
    brandId: string,
    actor: AuthenticatedUser,
    channel?: ContentChannel,
  ): Promise<ContentTemplateDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.contentTemplate.findMany({
      where: {
        OR: [{ brandId }, { brandId: null, organizationId: actor.organizationId }],
        channel,
        deletedAt: null,
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return rows.map((t) => this.toTemplateDto(t));
  }

  async updateTemplate(
    brandId: string,
    id: string,
    dto: UpdateContentTemplateDto,
    actor: AuthenticatedUser,
  ): Promise<ContentTemplateDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const template = await this.prisma.contentTemplate.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!template) throw new NotFoundException('template not found');
    const updated = await this.prisma.contentTemplate.update({
      where: { id },
      data: {
        ...dto,
        variables: dto.variables ? (dto.variables as Prisma.InputJsonValue) : undefined,
      },
    });
    return this.toTemplateDto(updated);
  }

  async removeTemplate(brandId: string, id: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const template = await this.prisma.contentTemplate.findFirst({
      where: { id, brandId, deletedAt: null },
    });
    if (!template) throw new NotFoundException('template not found');
    await this.prisma.contentTemplate.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- channel output parsing ----------
  parseChannelOutput(
    channel: ContentChannel,
    raw: string,
  ): {
    title: string | null;
    body: string;
    variants: unknown[];
    hashtags: string[];
  } {
    const text = raw.trim();
    const hashtags = Array.from(new Set(text.match(/#[A-Za-z0-9_]+/g) ?? []));
    const limited = hashtags.slice(0, CHANNEL_RULES[channel].maxHashtags);

    if (channel === 'EMAIL') {
      const subjectMatch = text.match(/^\s*SUBJECT\s*[:\-]\s*(.+?)\s*(?:\n|$)/i);
      const bodyMatch = text.match(/\n\s*BODY\s*[:\-]\s*([\s\S]+)$/i);
      return {
        title: subjectMatch?.[1]?.trim() ?? null,
        body: bodyMatch?.[1]?.trim() ?? text,
        variants: [],
        hashtags: [],
      };
    }

    if (channel === 'BLOG') {
      const titleMatch = text.match(/^\s*#\s+(.+)$/m) ?? text.match(/^\s*(?:Title:?\s*)(.+)$/im);
      return {
        title: titleMatch?.[1]?.trim() ?? null,
        body: text,
        variants: [],
        hashtags: [],
      };
    }

    if (channel === 'AD_COPY') {
      const variants = this.extractAdVariants(text);
      return { title: null, body: text, variants, hashtags: [] };
    }

    return { title: null, body: text, variants: [], hashtags: limited };
  }

  private extractAdVariants(text: string): unknown[] {
    const headlines = [...text.matchAll(/headline\s*\d*\s*[:\-]\s*(.+)/gi)].map((m) => m[1]!.trim());
    const bodies = [...text.matchAll(/(?:primary[_\s]?text|body)\s*\d*\s*[:\-]\s*(.+)/gi)].map((m) =>
      m[1]!.trim(),
    );
    const max = Math.max(headlines.length, bodies.length);
    if (max === 0) return [];
    const out: Array<{ headline?: string; body?: string }> = [];
    for (let i = 0; i < max; i++) {
      out.push({ headline: headlines[i], body: bodies[i] });
    }
    return out;
  }

  // ---------- helpers ----------
  private async loadBrand(brandId: string, actor: AuthenticatedUser) {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!brand) throw new NotFoundException('brand not found');
    return brand;
  }

  private async loadTemplate(brandId: string, templateId: string, actor: AuthenticatedUser) {
    const t = await this.prisma.contentTemplate.findFirst({
      where: {
        id: templateId,
        OR: [{ brandId }, { brandId: null, organizationId: actor.organizationId }],
        deletedAt: null,
      },
    });
    if (!t) throw new BadRequestException('templateId invalid for this brand');
    return t;
  }

  private assertRole(actor: AuthenticatedUser, allowed: SystemRole[]): void {
    if (!actor.roles.some((r) => allowed.includes(r))) {
      throw new ForbiddenException(`requires one of: ${allowed.join(', ')}`);
    }
  }

  private toGenerationDto(row: {
    id: string;
    brandId: string;
    channel: ContentChannel;
    status: ContentGenerationStatus;
    title: string | null;
    body: string | null;
    variants: unknown;
    hashtags: string[];
    provider: string | null;
    model: string | null;
    tokensInput: number | null;
    tokensOutput: number | null;
    durationMs: number | null;
    errorMessage: string | null;
    userPrompt: string;
    templateId: string | null;
    approvedAt: Date | null;
    approvedById: string | null;
    scheduledAt: Date | null;
    publishedAt: Date | null;
    socialAccountId: string | null;
    createdAt: Date;
  }): ContentGenerationDto {
    return {
      id: row.id,
      brandId: row.brandId,
      channel: row.channel,
      status: row.status,
      title: row.title,
      body: row.body,
      variants: Array.isArray(row.variants) ? row.variants : [],
      hashtags: row.hashtags,
      provider: row.provider,
      model: row.model,
      tokensInput: row.tokensInput,
      tokensOutput: row.tokensOutput,
      durationMs: row.durationMs,
      errorMessage: row.errorMessage,
      userPrompt: row.userPrompt,
      templateId: row.templateId,
      approvedAt: row.approvedAt,
      approvedById: row.approvedById,
      scheduledAt: row.scheduledAt,
      publishedAt: row.publishedAt,
      socialAccountId: row.socialAccountId,
      createdAt: row.createdAt,
    };
  }

  private toTemplateDto(row: {
    id: string;
    name: string;
    channel: ContentChannel;
    systemPrompt: string | null;
    promptTemplate: string;
    variables: unknown;
    isDefault: boolean;
    brandId: string | null;
    createdAt: Date;
  }): ContentTemplateDto {
    return {
      id: row.id,
      name: row.name,
      channel: row.channel,
      systemPrompt: row.systemPrompt,
      promptTemplate: row.promptTemplate,
      variables: Array.isArray(row.variables) ? (row.variables as string[]) : [],
      isDefault: row.isDefault,
      brandId: row.brandId,
      createdAt: row.createdAt,
    };
  }
}
