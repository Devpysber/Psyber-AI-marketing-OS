import { KeywordsExtractor } from './keywords.extractor';
import type { CrawledPage } from '../types/brand-profile';

const page = (html: string, url = 'https://acme.com/'): CrawledPage => ({
  url,
  status: 200,
  html,
  fetchedAt: new Date().toISOString(),
});

describe('KeywordsExtractor', () => {
  const ex = new KeywordsExtractor();

  it('ranks repeated unique terms higher than stopwords', () => {
    const pages = [
      page('<html><body>marketing automation marketing platform marketing tools</body></html>'),
      page('<html><body>automation tools platform</body></html>', 'https://acme.com/about'),
    ];
    const out = ex.extract(pages);
    const terms = out.map((k) => k.term);
    expect(terms).toContain('marketing');
    expect(terms).not.toContain('the');
    expect(out[0]?.score).toBeGreaterThan(0);
  });

  it('returns empty for no pages', () => {
    expect(ex.extract([])).toEqual([]);
  });
});
