import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, UnrecoverableError } from '@nestjs/common';
import type { Job } from 'bullmq';
import { BrandIntelligenceService } from './brand-intelligence.service';
import { BrandProfileBuilder } from './brand-profile.builder';
import { FetchError } from './crawler/http-fetcher';
import {
  ANALYZE_JOB,
  BRAND_INTELLIGENCE_QUEUE,
  type AnalyzeJobData,
} from './brand-intelligence.constants';

@Processor(BRAND_INTELLIGENCE_QUEUE, { concurrency: 4 })
export class BrandIntelligenceProcessor extends WorkerHost {
  private readonly logger = new Logger(BrandIntelligenceProcessor.name);

  constructor(
    private readonly service: BrandIntelligenceService,
    private readonly builder: BrandProfileBuilder,
  ) {
    super();
  }

  async process(job: Job<AnalyzeJobData>): Promise<unknown> {
    if (job.name !== ANALYZE_JOB) {
      throw new UnrecoverableError(`unknown job name: ${job.name}`);
    }
    const { jobId, url } = job.data;

    if (await this.service.isCanceled(jobId)) {
      this.logger.log(`job ${jobId} canceled before run; skipping`);
      return { skipped: true };
    }

    await this.service.markRunning(jobId, job.attemptsMade + 1);

    try {
      const profile = await this.builder.build(url);
      await this.service.markCompleted(jobId, profile as never);
      return { ok: true };
    } catch (err) {
      const msg = (err as Error).message;
      this.logger.warn(`job ${jobId} attempt ${job.attemptsMade + 1} failed: ${msg}`);

      const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      const permanent = err instanceof FetchError && !err.retryable;

      if (permanent || lastAttempt) {
        await this.service.markFailed(jobId, msg);
      }

      if (permanent) {
        throw new UnrecoverableError(msg);
      }
      throw err;
    }
  }
}
