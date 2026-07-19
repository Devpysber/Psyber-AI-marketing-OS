import { Injectable } from '@nestjs/common';
import { SiteCrawler } from './crawler/site-crawler';
import { ContactExtractor } from './extractors/contact.extractor';
import { KeywordsExtractor } from './extractors/keywords.extractor';
import { MetadataExtractor } from './extractors/metadata.extractor';
import { ProductsExtractor } from './extractors/products.extractor';
import { ServicesExtractor } from './extractors/services.extractor';
import { ToneExtractor } from './extractors/tone.extractor';
import type { BrandProfile } from './types/brand-profile';

@Injectable()
export class BrandProfileBuilder {
  constructor(
    private readonly crawler: SiteCrawler,
    private readonly metadata: MetadataExtractor,
    private readonly services: ServicesExtractor,
    private readonly products: ProductsExtractor,
    private readonly contact: ContactExtractor,
    private readonly keywords: KeywordsExtractor,
    private readonly tone: ToneExtractor,
  ) {}

  async build(url: string): Promise<BrandProfile> {
    const { pages, warnings } = await this.crawler.crawl(url);
    const [metadata, services, products, contact, keywords, tone] = await Promise.all([
      Promise.resolve(this.metadata.extract(pages)),
      Promise.resolve(this.services.extract(pages)),
      Promise.resolve(this.products.extract(pages)),
      Promise.resolve(this.contact.extract(pages)),
      Promise.resolve(this.keywords.extract(pages)),
      Promise.resolve(this.tone.extract(pages)),
    ]);

    return {
      url,
      fetchedAt: new Date().toISOString(),
      pagesCrawled: pages.map((p) => p.url),
      metadata,
      services,
      products,
      contact,
      keywords,
      tone,
      warnings,
    };
  }
}
