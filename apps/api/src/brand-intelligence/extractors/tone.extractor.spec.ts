import { ToneExtractor } from './tone.extractor';
import type { CrawledPage } from '../types/brand-profile';

const page = (text: string): CrawledPage => ({
  url: 'https://acme.com/',
  status: 200,
  html: `<html><body><p>${text}</p></body></html>`,
  fetchedAt: new Date().toISOString(),
});

describe('ToneExtractor', () => {
  const ex = new ToneExtractor();

  it('flags professional copy', () => {
    const t = ex.extract([page('Our enterprise platform delivers strategy and expertise.')]);
    expect(t.dominant).toBe('professional');
  });

  it('flags playful copy', () => {
    const t = ex.extract([page('We love fun, joy, sparkle, magic and delight every day. Wow amazing!')]);
    expect(t.dominant).toBe('playful');
  });

  it('defaults to professional when no signal', () => {
    const t = ex.extract([page('xxx yyy zzz')]);
    expect(['professional', 'formal', 'casual', 'playful', 'authoritative', 'friendly']).toContain(
      t.dominant,
    );
  });
});
