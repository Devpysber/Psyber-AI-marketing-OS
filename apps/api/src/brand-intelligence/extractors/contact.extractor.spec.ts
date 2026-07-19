import { ContactExtractor } from './contact.extractor';
import type { CrawledPage } from '../types/brand-profile';

const page = (html: string, url = 'https://acme.com/contact'): CrawledPage => ({
  url,
  status: 200,
  html,
  fetchedAt: new Date().toISOString(),
});

describe('ContactExtractor', () => {
  const ex = new ContactExtractor();

  it('parses mailto/tel + plain text + social links', () => {
    const html = `
      <html><body>
        <a href="mailto:hello@acme.com">Email</a>
        <a href="tel:+1-555-123-4567">Phone</a>
        <p>Backup: support@acme.com or +1 (555) 987 6543</p>
        <a href="https://twitter.com/acme">tw</a>
        <a href="https://www.linkedin.com/company/acme">li</a>
        <address>123 Main St, Springfield</address>
      </body></html>`;
    const c = ex.extract([page(html)]);
    expect(c.emails).toContain('hello@acme.com');
    expect(c.emails).toContain('support@acme.com');
    expect(c.phones.length).toBeGreaterThan(0);
    expect(c.socialUrls.twitter).toContain('twitter.com/acme');
    expect(c.socialUrls.linkedin).toContain('linkedin.com');
    expect(c.addresses.some((a) => a.includes('Springfield'))).toBe(true);
  });

  it('ignores image filename false-positives', () => {
    const html = '<html><body>image: logo@2x.png</body></html>';
    const c = ex.extract([page(html)]);
    expect(c.emails).not.toContain('logo@2x.png');
  });
});
