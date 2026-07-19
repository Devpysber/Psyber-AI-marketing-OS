import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { BRAND_INTELLIGENCE_QUEUE } from '../brand-intelligence/brand-intelligence.constants';
import { SOCIAL_PUBLISH_QUEUE } from '../social-publishing/social-publishing.constants';
import type { QueueStatsDto } from './dto/response.dto';

@Injectable()
export class QueueMonitorService {
  private readonly logger = new Logger(QueueMonitorService.name);

  constructor(
    @InjectQueue(BRAND_INTELLIGENCE_QUEUE) private readonly brandIntel: Queue,
    @InjectQueue(SOCIAL_PUBLISH_QUEUE) private readonly socialPublish: Queue,
  ) {}

  async listStats(): Promise<QueueStatsDto[]> {
    const queues = [
      { name: BRAND_INTELLIGENCE_QUEUE, queue: this.brandIntel },
      { name: SOCIAL_PUBLISH_QUEUE, queue: this.socialPublish },
    ];
    return Promise.all(queues.map((q) => this.statsFor(q.name, q.queue)));
  }

  async failedJobs(queueName: string, take = 50) {
    const queue = this.resolve(queueName);
    const jobs = await queue.getFailed(0, take - 1);
    return jobs.map((j) => ({
      id: j.id,
      name: j.name,
      data: j.data,
      attemptsMade: j.attemptsMade,
      failedReason: j.failedReason,
      timestamp: new Date(j.timestamp),
    }));
  }

  async retryJob(queueName: string, jobId: string): Promise<{ retried: boolean }> {
    const queue = this.resolve(queueName);
    const job = await queue.getJob(jobId);
    if (!job) return { retried: false };
    await job.retry();
    return { retried: true };
  }

  async removeJob(queueName: string, jobId: string): Promise<{ removed: boolean }> {
    const queue = this.resolve(queueName);
    const job = await queue.getJob(jobId);
    if (!job) return { removed: false };
    await job.remove();
    return { removed: true };
  }

  async pause(queueName: string): Promise<void> {
    await this.resolve(queueName).pause();
  }

  async resume(queueName: string): Promise<void> {
    await this.resolve(queueName).resume();
  }

  private async statsFor(name: string, queue: Queue): Promise<QueueStatsDto> {
    try {
      const counts = await queue.getJobCounts(
        'waiting',
        'active',
        'completed',
        'failed',
        'delayed',
        'paused',
      );
      return {
        name,
        waiting: counts.waiting ?? 0,
        active: counts.active ?? 0,
        completed: counts.completed ?? 0,
        failed: counts.failed ?? 0,
        delayed: counts.delayed ?? 0,
        paused: counts.paused ?? 0,
      };
    } catch (err) {
      this.logger.warn(`queue stats ${name} failed: ${(err as Error).message}`);
      return { name, waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0, paused: 0 };
    }
  }

  private resolve(name: string): Queue {
    if (name === BRAND_INTELLIGENCE_QUEUE) return this.brandIntel;
    if (name === SOCIAL_PUBLISH_QUEUE) return this.socialPublish;
    throw new Error(`unknown queue: ${name}`);
  }
}
