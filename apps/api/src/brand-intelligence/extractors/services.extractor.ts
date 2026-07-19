import { Injectable } from '@nestjs/common';
import type { CrawledPage } from '../types/brand-profile';
import { load } from './html-utils';

const SERVICE_PATH_HINTS = ['service', 'what-we-do', 'solutions', 'offerings'];
const SERVICE_KEYWORDS = ['service', 'solution', 'offering', 'capability'];

@Injectable()
export class ServicesExtractor {
  extract(pages: CrawledPage[]): string[] {
    const collected = new Set<string>();

    for (const page of pages) {
      const isServicesPage = SERVICE_PATH_HINTS.some((h) => page.url.toLowerCase().includes(h));
      const $ = load(page.html);

      $('h1, h2, h3').each((_, el) => {
        const text = $(el).text().trim();
        if (!text || text.length > 80) return;
        if (isServicesPage) {
          collected.add(text);
        } else if (this.looksLikeService(text)) {
          collected.add(text);
        }
      });

      if (isServicesPage) {
        $('ul li, ol li').each((_, el) => {
          const text = $(el).text().trim();
          if (text.length > 3 && text.length < 120) collected.add(text);
        });
      }
    }

    return Array.from(collected)
      .filter((s) => !/cookie|privacy|terms|menu|navigation/i.test(s))
      .slice(0, 25);
  }

  private looksLikeService(text: string): boolean {
    const lower = text.toLowerCase();
    return SERVICE_KEYWORDS.some((k) => lower.includes(k));
  }
}
