import * as cheerio from 'cheerio';

export type CheerioRoot = cheerio.CheerioAPI;

export function load(html: string): CheerioRoot {
  return cheerio.load(html);
}

export function visibleText($: CheerioRoot): string {
  $('script, style, noscript, template').remove();
  return $('body').text().replace(/\s+/g, ' ').trim();
}

export function absoluteUrl(base: string, href: string | undefined): string | null {
  if (!href) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}
