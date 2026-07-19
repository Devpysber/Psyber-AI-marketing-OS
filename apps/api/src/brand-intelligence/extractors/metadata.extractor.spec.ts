import { MetadataExtractor } from './metadata.extractor';
import type { CrawledPage } from '../types/brand-profile';

const page = (html: string, url = 'https://acme.com/'): CrawledPage => ({
  url,
  status: 200,
  html,
  fetchedAt: new Date().toISOString(),
});

describe('MetadataExtractor', () => {
  const ex = new MetadataExtractor();

  it('extracts title + description + og + favicon + lang', () => {
    const html = `
      <!doctype html>
      <html lang="en-US">
        <head>
          <title>Acme — Home</title>
          <meta name="description" content="We build things." />
          <meta property="og:image" content="/og.png" />
          <meta property="og:type" content="website" />
          <meta name="theme-color" content="#0055FF" />
          <link rel="canonical" href="https://acme.com/" />
          <link rel="icon" href="/fav.ico" />
        </head>
        <body></body>
      </html>`;
    const m = ex.extract([page(html)]);
    expect(m.title).toBe('Acme — Home');
    expect(m.description).toBe('We build things.');
    expect(m.ogImage).toBe('https://acme.com/og.png');
    expect(m.ogType).toBe('website');
    expect(m.themeColor).toBe('#0055FF');
    expect(m.canonicalUrl).toBe('https://acme.com/');
    expect(m.favicon).toBe('https://acme.com/fav.ico');
    expect(m.language).toBe('en');
  });

  it('returns empty when no pages', () => {
    const m = ex.extract([]);
    expect(m.title).toBeNull();
    expect(m.description).toBeNull();
  });
});
