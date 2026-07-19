import { UnrecoverableError } from '@nestjs/common';
import { BrandIntelligenceProcessor } from './brand-intelligence.processor';
import { FetchError } from './crawler/http-fetcher';
import type { AnalyzeJobData } from './brand-intelligence.constants';

const makeJob = (over: Partial<{ attemptsMade: number; attempts: number; data: AnalyzeJobData }> = {}) =>
  ({
    name: 'analyze',
    attemptsMade: over.attemptsMade ?? 0,
    opts: { attempts: over.attempts ?? 5 },
    data:
      over.data ?? {
        jobId: 'j1',
        brandId: 'b1',
        organizationId: 'o1',
        url: 'https://acme.com/',
      },
  }) as never;

describe('BrandIntelligenceProcessor', () => {
  const buildProfile = jest.fn();
  const service = {
    isCanceled: jest.fn(),
    markRunning: jest.fn(),
    markCompleted: jest.fn(),
    markFailed: jest.fn(),
  };
  const builder = { build: buildProfile };
  const processor = new BrandIntelligenceProcessor(service as never, builder as never);

  beforeEach(() => jest.clearAllMocks());

  it('skips when canceled', async () => {
    service.isCanceled.mockResolvedValue(true);
    const out = await processor.process(makeJob());
    expect(out).toEqual({ skipped: true });
    expect(builder.build).not.toHaveBeenCalled();
  });

  it('builds profile + marks completed', async () => {
    service.isCanceled.mockResolvedValue(false);
    buildProfile.mockResolvedValue({ url: 'https://acme.com/' });
    const out = await processor.process(makeJob());
    expect(service.markRunning).toHaveBeenCalledWith('j1', 1);
    expect(service.markCompleted).toHaveBeenCalledWith('j1', { url: 'https://acme.com/' });
    expect(out).toEqual({ ok: true });
  });

  it('throws Unrecoverable on permanent FetchError + marks failed', async () => {
    service.isCanceled.mockResolvedValue(false);
    buildProfile.mockRejectedValue(new FetchError('http 404', 404, false));
    await expect(processor.process(makeJob({ attempts: 5 }))).rejects.toBeInstanceOf(UnrecoverableError);
    expect(service.markFailed).toHaveBeenCalled();
  });

  it('rethrows transient on non-final attempt (no markFailed yet)', async () => {
    service.isCanceled.mockResolvedValue(false);
    buildProfile.mockRejectedValue(new FetchError('timeout', undefined, true));
    await expect(processor.process(makeJob({ attemptsMade: 1, attempts: 5 }))).rejects.toThrow('timeout');
    expect(service.markFailed).not.toHaveBeenCalled();
  });

  it('marks failed on last attempt for retryable error', async () => {
    service.isCanceled.mockResolvedValue(false);
    buildProfile.mockRejectedValue(new FetchError('timeout', undefined, true));
    await expect(processor.process(makeJob({ attemptsMade: 4, attempts: 5 }))).rejects.toThrow();
    expect(service.markFailed).toHaveBeenCalled();
  });

  it('rejects unknown job name', async () => {
    await expect(
      processor.process({ ...(makeJob() as never), name: 'unknown' } as never),
    ).rejects.toBeInstanceOf(UnrecoverableError);
  });
});
