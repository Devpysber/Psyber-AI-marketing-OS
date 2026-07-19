import { UnrecoverableError } from '@nestjs/common';
import { ContentStatus, SocialPlatform } from '@prisma/client';
import { PublishError } from './publish-error';
import { SocialPublishingProcessor } from './social-publishing.processor';

const makeJob = (over: Partial<{ attemptsMade: number; attempts: number }> = {}) =>
  ({
    name: 'publish',
    id: 'job-1',
    attemptsMade: over.attemptsMade ?? 0,
    opts: { attempts: over.attempts ?? 5 },
    data: {
      contentPostId: 'p1',
      brandId: 'b1',
      organizationId: 'o1',
    },
  }) as never;

const basePost = {
  id: 'p1',
  status: ContentStatus.SCHEDULED,
  caption: 'hi',
  hashtags: [],
  mediaUrls: [],
  deletedAt: null,
  socialAccount: {
    id: 'a1',
    platform: SocialPlatform.X,
    externalId: 'ext-1',
    handle: '@acme',
    accessToken: 'tok',
    refreshToken: null,
    metadata: {},
  },
};

describe('SocialPublishingProcessor', () => {
  const service = {
    loadPostForJob: jest.fn(),
    markPublishing: jest.fn(),
    markPublished: jest.fn(),
    markFailed: jest.fn(),
  };
  const publisher = { publish: jest.fn() };
  const registry = { get: jest.fn().mockReturnValue(publisher) };
  const processor = new SocialPublishingProcessor(service as never, registry as never);

  beforeEach(() => jest.clearAllMocks());

  it('skips when post missing', async () => {
    service.loadPostForJob.mockResolvedValue(null);
    const out = await processor.process(makeJob());
    expect(out).toEqual({ skipped: true });
  });

  it('skips already published', async () => {
    service.loadPostForJob.mockResolvedValue({ ...basePost, status: ContentStatus.PUBLISHED });
    const out = await processor.process(makeJob());
    expect(out).toEqual({ skipped: 'already-published' });
  });

  it('publishes successfully', async () => {
    service.loadPostForJob.mockResolvedValue(basePost);
    publisher.publish.mockResolvedValue({ externalPostId: 'ext-2', externalPostUrl: 'https://x/1' });
    const out = await processor.process(makeJob());
    expect(service.markPublished).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ externalPostId: 'ext-2' }),
    );
    expect((out as { externalPostId: string }).externalPostId).toBe('ext-2');
  });

  it('throws UnrecoverableError on permanent failure + marks FAILED', async () => {
    service.loadPostForJob.mockResolvedValue(basePost);
    publisher.publish.mockRejectedValue(new PublishError('bad request', false, 400));
    await expect(processor.process(makeJob())).rejects.toBeInstanceOf(UnrecoverableError);
    expect(service.markFailed).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ permanent: true }),
    );
  });

  it('retries transient errors (non-final attempt)', async () => {
    service.loadPostForJob.mockResolvedValue(basePost);
    publisher.publish.mockRejectedValue(new PublishError('500', true, 500));
    await expect(processor.process(makeJob({ attemptsMade: 1, attempts: 5 }))).rejects.toThrow('500');
    expect(service.markFailed).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ permanent: false }),
    );
  });

  it('marks permanent on last attempt for retryable', async () => {
    service.loadPostForJob.mockResolvedValue(basePost);
    publisher.publish.mockRejectedValue(new PublishError('500', true, 500));
    await expect(processor.process(makeJob({ attemptsMade: 4, attempts: 5 }))).rejects.toThrow();
    expect(service.markFailed).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ permanent: true }),
    );
  });
});
