import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, UnrecoverableError } from '@nestjs/common';
import { ContentStatus } from '@prisma/client';
import type { Job } from 'bullmq';
import { PublishError } from './publish-error';
import { PublisherRegistry } from './publisher.registry';
import {
  PUBLISH_JOB,
  SOCIAL_PUBLISH_QUEUE,
  type PublishJobData,
} from './social-publishing.constants';
import { SocialPublishingService } from './social-publishing.service';

@Processor(SOCIAL_PUBLISH_QUEUE, { concurrency: 8 })
export class SocialPublishingProcessor extends WorkerHost {
  private readonly logger = new Logger(SocialPublishingProcessor.name);

  constructor(
    private readonly service: SocialPublishingService,
    private readonly registry: PublisherRegistry,
  ) {
    super();
  }

  async process(job: Job<PublishJobData>): Promise<unknown> {
    if (job.name !== PUBLISH_JOB) {
      throw new UnrecoverableError(`unknown job name: ${job.name}`);
    }

    const { contentPostId } = job.data;
    const attempt = job.attemptsMade + 1;
    const startedAt = Date.now();

    const post = await this.service.loadPostForJob(contentPostId);
    if (!post) {
      this.logger.warn(`post ${contentPostId} missing; dropping job`);
      return { skipped: true };
    }
    if (post.status === ContentStatus.PUBLISHED) {
      return { skipped: 'already-published' };
    }
    if (post.status === ContentStatus.ARCHIVED || post.deletedAt) {
      return { skipped: 'archived' };
    }
    if (!post.socialAccount) {
      throw new UnrecoverableError('post has no social account');
    }

    await this.service.markPublishing(contentPostId, attempt, job.id ?? undefined);

    const publisher = this.registry.get(post.socialAccount.platform);

    try {
      const result = await publisher.publish({
        account: {
          id: post.socialAccount.id,
          externalId: post.socialAccount.externalId,
          handle: post.socialAccount.handle,
          accessToken: post.socialAccount.accessToken,
          refreshToken: post.socialAccount.refreshToken,
          metadata: (post.socialAccount.metadata ?? {}) as Record<string, unknown>,
        },
        caption: post.caption ?? '',
        hashtags: post.hashtags,
        mediaUrls: post.mediaUrls,
      });
      await this.service.markPublished(contentPostId, {
        externalPostId: result.externalPostId,
        externalPostUrl: result.externalPostUrl,
        durationMs: Date.now() - startedAt,
      });
      return { ok: true, externalPostId: result.externalPostId };
    } catch (err) {
      const msg = (err as Error).message;
      const permanent = err instanceof PublishError ? !err.retryable : false;
      const lastAttempt = attempt >= (job.opts.attempts ?? 1);
      const final = permanent || lastAttempt;

      await this.service.markFailed(contentPostId, {
        message: msg,
        attempt,
        durationMs: Date.now() - startedAt,
        permanent: final,
      });

      if (permanent) throw new UnrecoverableError(msg);
      throw err;
    }
  }
}
