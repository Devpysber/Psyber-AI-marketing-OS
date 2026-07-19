import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AiKind,
  AiStatus,
  AiProvider as ProviderEnum,
  type Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AIProviderRegistry } from './ai-provider.registry';
import type { GenerateTextDto } from './dto/generate-text.dto';
import type { GenerateImageDto } from './dto/generate-image.dto';
import type { GenerateVideoDto } from './dto/generate-video.dto';
import type { AiGenerationDto, AvailableProviderDto } from './dto/ai-response.dto';

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: AIProviderRegistry,
  ) {}

  listProviders(): AvailableProviderDto[] {
    return this.registry.list().map((p) => ({ key: p.key, kinds: p.kinds }));
  }

  async generateText(
    brandId: string,
    dto: GenerateTextDto,
    actor: AuthenticatedUser,
  ): Promise<AiGenerationDto> {
    return this.run({
      brandId,
      actor,
      provider: dto.provider,
      model: dto.model,
      kind: AiKind.TEXT,
      prompt: dto.prompt,
      systemPrompt: dto.systemPrompt,
      parameters: {
        maxTokens: dto.maxTokens,
        temperature: dto.temperature,
        topP: dto.topP,
        stop: dto.stop,
      },
      exec: (p) =>
        p.generateText({
          model: dto.model,
          prompt: dto.prompt,
          systemPrompt: dto.systemPrompt,
          maxTokens: dto.maxTokens,
          temperature: dto.temperature,
          topP: dto.topP,
          stop: dto.stop,
        }),
      pickResult: (r) => ({ text: r.text, finishReason: r.finishReason }),
    });
  }

  async generateImage(
    brandId: string,
    dto: GenerateImageDto,
    actor: AuthenticatedUser,
  ): Promise<AiGenerationDto> {
    return this.run({
      brandId,
      actor,
      provider: dto.provider,
      model: dto.model,
      kind: AiKind.IMAGE,
      prompt: dto.prompt,
      parameters: {
        size: dto.size,
        aspectRatio: dto.aspectRatio,
        count: dto.count,
        quality: dto.quality,
        seed: dto.seed,
        negativePrompt: dto.negativePrompt,
      },
      exec: (p) =>
        p.generateImage({
          model: dto.model,
          prompt: dto.prompt,
          negativePrompt: dto.negativePrompt,
          size: dto.size,
          aspectRatio: dto.aspectRatio,
          count: dto.count,
          quality: dto.quality,
          seed: dto.seed,
        }),
      pickResult: (r) => ({ images: r.images }),
    });
  }

  async generateVideo(
    brandId: string,
    dto: GenerateVideoDto,
    actor: AuthenticatedUser,
  ): Promise<AiGenerationDto> {
    return this.run({
      brandId,
      actor,
      provider: dto.provider,
      model: dto.model,
      kind: AiKind.VIDEO,
      prompt: dto.prompt,
      parameters: {
        durationSec: dto.durationSec,
        resolution: dto.resolution,
        aspectRatio: dto.aspectRatio,
        seed: dto.seed,
      },
      exec: (p) =>
        p.generateVideo({
          model: dto.model,
          prompt: dto.prompt,
          durationSec: dto.durationSec,
          resolution: dto.resolution,
          aspectRatio: dto.aspectRatio,
          seed: dto.seed,
        }),
      pickResult: (r) => ({
        videoUrl: r.videoUrl,
        jobId: r.jobId,
        status: r.status,
      }),
    });
  }

  async findOne(brandId: string, id: string, actor: AuthenticatedUser): Promise<AiGenerationDto> {
    await this.loadBrand(brandId, actor);
    const row = await this.prisma.aiGeneration.findFirst({ where: { id, brandId } });
    if (!row) throw new NotFoundException('generation not found');
    return this.toDto(row);
  }

  // ---------- core runner ----------
  private async run<TRes extends { tokensInput: number | null; tokensOutput: number | null; costCents: number | null }>(
    args: {
      brandId: string;
      actor: AuthenticatedUser;
      provider: ProviderEnum;
      model: string;
      kind: AiKind;
      prompt: string;
      systemPrompt?: string;
      parameters: Record<string, unknown>;
      exec: (p: ReturnType<AIProviderRegistry['getForKind']>) => Promise<TRes>;
      pickResult: (r: TRes) => Record<string, unknown>;
    },
  ): Promise<AiGenerationDto> {
    await this.loadBrand(args.brandId, args.actor);
    const providerImpl = this.registry.getForKind(args.provider, args.kind);

    const row = await this.prisma.aiGeneration.create({
      data: {
        brandId: args.brandId,
        provider: args.provider,
        model: args.model,
        kind: args.kind,
        status: AiStatus.RUNNING,
        prompt: args.prompt,
        systemPrompt: args.systemPrompt,
        parameters: this.cleanJson(args.parameters),
      },
    });

    const startedAt = Date.now();
    try {
      const result = await args.exec(providerImpl);
      const durationMs = Date.now() - startedAt;
      const persisted = await this.prisma.aiGeneration.update({
        where: { id: row.id },
        data: {
          status: AiStatus.SUCCEEDED,
          result: this.cleanJson(args.pickResult(result)),
          tokensInput: result.tokensInput,
          tokensOutput: result.tokensOutput,
          costCents: result.costCents,
          durationMs,
        },
      });
      return this.toDto(persisted);
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const msg = (err as Error).message;
      this.logger.warn(`ai ${args.provider}/${args.model} failed: ${msg}`);
      await this.prisma.aiGeneration.update({
        where: { id: row.id },
        data: {
          status: AiStatus.FAILED,
          errorMessage: msg.slice(0, 2000),
          durationMs,
        },
      });
      throw err;
    }
  }

  // ---------- helpers ----------
  private async loadBrand(brandId: string, actor: AuthenticatedUser) {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!brand) throw new NotFoundException('brand not found');
    return brand;
  }

  private cleanJson(obj: Record<string, unknown>): Prisma.InputJsonValue {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) out[k] = v as never;
    }
    return out as Prisma.InputJsonValue;
  }

  private toDto(row: {
    id: string;
    provider: ProviderEnum;
    model: string;
    kind: AiKind;
    status: AiStatus;
    result: unknown;
    tokensInput: number | null;
    tokensOutput: number | null;
    costCents: number | null;
    durationMs: number | null;
    errorMessage: string | null;
    createdAt: Date;
  }): AiGenerationDto {
    return {
      id: row.id,
      provider: row.provider,
      model: row.model,
      kind: row.kind,
      status: row.status,
      result: row.result,
      tokensInput: row.tokensInput,
      tokensOutput: row.tokensOutput,
      costCents: row.costCents,
      durationMs: row.durationMs,
      errorMessage: row.errorMessage,
      createdAt: row.createdAt,
    };
  }
}
