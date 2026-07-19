import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { IntelligenceJobStatus, type Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import {
  ANALYZE_JOB,
  BRAND_INTELLIGENCE_QUEUE,
  type AnalyzeJobData,
} from './brand-intelligence.constants';
import type { AnalyzeWebsiteDto } from './dto/analyze-website.dto';
import type { IntelligenceJobDto } from './dto/intelligence-job.dto';

@Injectable()
export class BrandIntelligenceService {
  private readonly logger = new Logger(BrandIntelligenceService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(BRAND_INTELLIGENCE_QUEUE) private readonly queue: Queue<AnalyzeJobData>,
  ) {}

  async enqueue(
    brandId: string,
    dto: AnalyzeWebsiteDto,
    actor: AuthenticatedUser,
  ): Promise<IntelligenceJobDto> {
    const brand = await this.loadBrand(brandId, actor);
    const url = this.normalizeUrl(dto.url);

    const job = await this.prisma.brandIntelligenceJob.create({
      data: {
        brandId: brand.id,
        organizationId: brand.organizationId,
        url,
        status: IntelligenceJobStatus.QUEUED,
        createdById: actor.id,
      },
    });

    try {
      const queued = await this.queue.add(
        ANALYZE_JOB,
        {
          jobId: job.id,
          brandId: brand.id,
          organizationId: brand.organizationId,
          url,
        },
        {
          attempts: 5,
          backoff: { type: 'exponential', delay: 10_000 },
          removeOnComplete: { count: 1000 },
          removeOnFail: { count: 1000 },
        },
      );
      await this.prisma.brandIntelligenceJob.update({
        where: { id: job.id },
        data: { queueJobId: queued.id ?? null },
      });
    } catch (err) {
      await this.markFailed(job.id, `failed to enqueue: ${(err as Error).message}`);
      throw err;
    }

    return this.findOne(brandId, job.id, actor);
  }

  async findOne(
    brandId: string,
    jobId: string,
    actor: AuthenticatedUser,
  ): Promise<IntelligenceJobDto> {
    await this.loadBrand(brandId, actor);
    const job = await this.prisma.brandIntelligenceJob.findFirst({
      where: { id: jobId, brandId },
    });
    if (!job) throw new NotFoundException('intelligence job not found');
    return this.toDto(job);
  }

  async listForBrand(brandId: string, actor: AuthenticatedUser): Promise<IntelligenceJobDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.brandIntelligenceJob.findMany({
      where: { brandId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => this.toDto(r));
  }

  async cancel(brandId: string, jobId: string, actor: AuthenticatedUser): Promise<IntelligenceJobDto> {
    await this.loadBrand(brandId, actor);
    const job = await this.prisma.brandIntelligenceJob.findFirst({
      where: { id: jobId, brandId },
    });
    if (!job) throw new NotFoundException('intelligence job not found');
    if (job.status === IntelligenceJobStatus.COMPLETED) {
      return this.toDto(job);
    }

    if (job.queueJobId) {
      try {
        const bull = await this.queue.getJob(job.queueJobId);
        await bull?.remove();
      } catch (err) {
        this.logger.warn(`failed to remove bull job ${job.queueJobId}: ${(err as Error).message}`);
      }
    }

    const updated = await this.prisma.brandIntelligenceJob.update({
      where: { id: job.id },
      data: { status: IntelligenceJobStatus.CANCELED, completedAt: new Date() },
    });
    return this.toDto(updated);
  }

  // ---------- internal (called by processor) ----------
  markRunning(jobId: string, attempt: number): Promise<unknown> {
    return this.prisma.brandIntelligenceJob.update({
      where: { id: jobId },
      data: {
        status: IntelligenceJobStatus.RUNNING,
        attempts: attempt,
        startedAt: new Date(),
      },
    });
  }

  markCompleted(jobId: string, result: Prisma.InputJsonValue): Promise<unknown> {
    return this.prisma.brandIntelligenceJob.update({
      where: { id: jobId },
      data: {
        status: IntelligenceJobStatus.COMPLETED,
        result,
        completedAt: new Date(),
        error: null,
      },
    });
  }

  markFailed(jobId: string, message: string): Promise<unknown> {
    return this.prisma.brandIntelligenceJob.update({
      where: { id: jobId },
      data: {
        status: IntelligenceJobStatus.FAILED,
        error: message.slice(0, 2000),
        completedAt: new Date(),
      },
    });
  }

  async isCanceled(jobId: string): Promise<boolean> {
    const row = await this.prisma.brandIntelligenceJob.findUnique({
      where: { id: jobId },
      select: { status: true },
    });
    return row?.status === IntelligenceJobStatus.CANCELED;
  }

  // ---------- helpers ----------
  private async loadBrand(brandId: string, actor: AuthenticatedUser) {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!brand) throw new NotFoundException('brand not found');
    return brand;
  }

  private normalizeUrl(raw: string): string {
    const trimmed = raw.trim();
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const u = new URL(withProto);
      return u.toString();
    } catch {
      throw new ForbiddenException('invalid url');
    }
  }

  private toDto(job: {
    id: string;
    brandId: string;
    url: string;
    status: IntelligenceJobStatus;
    attempts: number;
    startedAt: Date | null;
    completedAt: Date | null;
    error: string | null;
    result: unknown;
    createdAt: Date;
  }): IntelligenceJobDto {
    return {
      id: job.id,
      brandId: job.brandId,
      url: job.url,
      status: job.status,
      attempts: job.attempts,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      error: job.error,
      result: job.result,
      createdAt: job.createdAt,
    };
  }
}
