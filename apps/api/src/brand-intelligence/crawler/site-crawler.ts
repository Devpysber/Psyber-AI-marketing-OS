import { Injectable, Logger } from '@nestjs/common';
import { HttpFetcher } from './http-fetcher';
import type { CrawledPage } from '../types/brand-profile';

const COMMON_PATHS = [
  '/',
  '/about',
  '/about-us',
  '/services',
  '/what-we-do',
  '/products',
  '/shop',
  '/contact',
  '/contact-us',
];

const MAX_PAGES = 8;

@Injectable()
export class SiteCrawler {
  private readonly logger = new Logger(SiteCrawler.name);

  constructor(private readonly fetcher: HttpFetcher) {}

  async crawl(rawUrl: string): Promise<{ pages: CrawledPage[]; warnings: string[] }> {
    const root = this.normalizeRoot(rawUrl);
    const warnings: string[] = [];
    const seen = new Set<string>();
    const queue = this.candidateUrls(root);
    const pages: CrawledPage[] = [];

    for (const url of queue) {
      if (pages.length >= MAX_PAGES) break;
      if (seen.has(url)) continue;
      seen.add(url);
      try {
        const res = await this.fetcher.fetchHtml(url);
        pages.push({ url: res.url, status: res.status, html: res.html, fetchedAt: new Date().toISOString() });
      } catch (err) {
        warnings.push(`crawl ${url}: ${(err as Error).message}`);
        this.logger.debug(`crawl miss ${url}: ${(err as Error).message}`);
      }
    }

    if (pages.length === 0) {
      throw new Error(`no pages could be crawled at ${rawUrl}`);
    }
    return { pages, warnings };
  }

  private normalizeRoot(rawUrl: string): URL {
    let u = rawUrl.trim();
    if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    const parsed = new URL(u);
    parsed.hash = '';
    parsed.search = '';
    parsed.pathname = '/';
    return parsed;
  }

  private candidateUrls(root: URL): string[] {
    return COMMON_PATHS.map((p) => new URL(p, root).toString());
  }
}
