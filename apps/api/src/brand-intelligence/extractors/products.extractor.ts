import { Injectable } from '@nestjs/common';
import type { BrandProfileProduct, CrawledPage } from '../types/brand-profile';
import { absoluteUrl, load } from './html-utils';

const PRODUCT_PATH_HINTS = ['product', 'shop', 'store', 'pricing'];

@Injectable()
export class ProductsExtractor {
  extract(pages: CrawledPage[]): BrandProfileProduct[] {
    const collected = new Map<string, BrandProfileProduct>();

    for (const page of pages) {
      const $ = load(page.html);

      // JSON-LD schema.org Product
      $('script[type="application/ld+json"]').each((_, el) => {
        const raw = $(el).contents().text();
        try {
          const parsed = JSON.parse(raw);
          const items = Array.isArray(parsed) ? parsed : [parsed];
          for (const node of items) {
            this.collectFromLdNode(node, page.url, collected);
          }
        } catch {
          // ignore malformed
        }
      });

      // Heuristic product cards on product/shop pages
      const isProductPage = PRODUCT_PATH_HINTS.some((h) => page.url.toLowerCase().includes(h));
      if (isProductPage) {
        $('[itemtype*="Product"], .product, .product-card, [data-product]').each((_, el) => {
          const node = $(el);
          const name =
            node.find('[itemprop="name"]').first().text().trim() ||
            node.find('h2, h3, .product-title, [class*="title"]').first().text().trim();
          if (!name) return;
          const url = absoluteUrl(page.url, node.find('a').first().attr('href'));
          const price =
            node.find('[itemprop="price"]').attr('content') ||
            node.find('.price, [class*="price"]').first().text().trim() ||
            null;
          const imageUrl = absoluteUrl(page.url, node.find('img').first().attr('src'));
          const description = node.find('p, .description').first().text().trim() || null;
          collected.set(name, { name, url, price, imageUrl, description });
        });
      }
    }

    return Array.from(collected.values()).slice(0, 50);
  }

  private collectFromLdNode(
    node: unknown,
    baseUrl: string,
    out: Map<string, BrandProfileProduct>,
  ): void {
    if (!node || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;
    const type = obj['@type'];
    const isProduct =
      type === 'Product' || (Array.isArray(type) && type.includes('Product'));
    if (!isProduct) return;
    const name = typeof obj.name === 'string' ? obj.name : null;
    if (!name) return;
    const url = absoluteUrl(baseUrl, typeof obj.url === 'string' ? obj.url : undefined);
    const description = typeof obj.description === 'string' ? obj.description : null;
    const imageUrl = absoluteUrl(
      baseUrl,
      typeof obj.image === 'string'
        ? obj.image
        : Array.isArray(obj.image)
          ? (obj.image as unknown[])[0]?.toString()
          : undefined,
    );
    const offers = obj.offers as Record<string, unknown> | undefined;
    const price =
      typeof offers?.price === 'string' || typeof offers?.price === 'number'
        ? String(offers.price)
        : null;
    out.set(name, { name, url, description, imageUrl, price });
  }
}
