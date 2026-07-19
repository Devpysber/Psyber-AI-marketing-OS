import { ServicesExtractor } from './services.extractor';
import type { CrawledPage } from '../types/brand-profile';

const page = (html: string, url = 'https://acme.com/'): CrawledPage => ({
  url,
  status: 200,
  html,
  fetchedAt: new Date().toISOString(),
});

describe('ServicesExtractor', () => {
  const ex = new ServicesExtractor();

  it('pulls list items from /services page', () => {
    const html = `<html><body><h1>Services</h1><ul>
      <li>SEO Audit</li><li>Content Strategy</li><li>Paid Ads</li>
    </ul></body></html>`;
    const out = ex.extract([page(html, 'https://acme.com/services')]);
    expect(out).toEqual(expect.arrayContaining(['SEO Audit', 'Content Strategy', 'Paid Ads']));
  });

  it('picks headings containing keyword on non-service pages', () => {
    const html = `<html><body><h2>Our Solutions</h2><h2>Press release</h2></body></html>`;
    const out = ex.extract([page(html)]);
    expect(out).toContain('Our Solutions');
    expect(out).not.toContain('Press release');
  });

  it('filters cookie/privacy noise', () => {
    const html = `<html><body><h2>Cookie Policy</h2></body></html>`;
    expect(ex.extract([page(html, 'https://acme.com/services')])).not.toContain('Cookie Policy');
  });
});
