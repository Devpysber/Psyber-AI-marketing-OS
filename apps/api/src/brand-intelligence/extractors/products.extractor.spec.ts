import { ProductsExtractor } from './products.extractor';
import type { CrawledPage } from '../types/brand-profile';

const page = (html: string, url = 'https://acme.com/products'): CrawledPage => ({
  url,
  status: 200,
  html,
  fetchedAt: new Date().toISOString(),
});

describe('ProductsExtractor', () => {
  const ex = new ProductsExtractor();

  it('parses schema.org JSON-LD Product', () => {
    const ld = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Widget Pro',
      url: '/widget-pro',
      description: 'Best widget ever',
      image: 'https://acme.com/img.png',
      offers: { '@type': 'Offer', price: '49.99' },
    };
    const html = `<html><body><script type="application/ld+json">${JSON.stringify(ld)}</script></body></html>`;
    const out = ex.extract([page(html)]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      name: 'Widget Pro',
      price: '49.99',
      url: 'https://acme.com/widget-pro',
    });
  });

  it('parses heuristic product cards on product page', () => {
    const html = `
      <html><body>
        <div class="product"><h3 class="product-title">Acme Hat</h3>
          <span class="price">$19</span><a href="/p/hat">link</a></div>
        <div class="product"><h3>Acme Mug</h3><span class="price">$9</span></div>
      </body></html>`;
    const out = ex.extract([page(html)]);
    expect(out.map((p) => p.name).sort()).toEqual(['Acme Hat', 'Acme Mug']);
  });

  it('ignores malformed ld+json silently', () => {
    const html = '<script type="application/ld+json">not json</script>';
    expect(ex.extract([page(html)])).toEqual([]);
  });
});
