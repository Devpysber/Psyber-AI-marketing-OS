import { BadRequestException } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { PublisherRegistry } from './publisher.registry';
import type { SocialPublisher } from './types/social-publisher';

const mk = (p: SocialPlatform): SocialPublisher =>
  ({ platform: p, startOAuth: jest.fn(), exchangeCode: jest.fn(), publish: jest.fn(), verifyWebhook: jest.fn() }) as never;

describe('PublisherRegistry', () => {
  const fb = mk(SocialPlatform.FACEBOOK);
  const ig = mk(SocialPlatform.INSTAGRAM);
  const li = mk(SocialPlatform.LINKEDIN);
  const x = mk(SocialPlatform.X);
  const r = new PublisherRegistry([fb, ig, li, x]);

  it('get returns matching publisher', () => {
    expect(r.get(SocialPlatform.LINKEDIN)).toBe(li);
  });

  it('throws BadRequest on missing', () => {
    const empty = new PublisherRegistry([]);
    expect(() => empty.get(SocialPlatform.X)).toThrow(BadRequestException);
  });

  it('list returns registered platforms', () => {
    expect(r.list()).toEqual([
      SocialPlatform.FACEBOOK,
      SocialPlatform.INSTAGRAM,
      SocialPlatform.LINKEDIN,
      SocialPlatform.X,
    ]);
  });
});
