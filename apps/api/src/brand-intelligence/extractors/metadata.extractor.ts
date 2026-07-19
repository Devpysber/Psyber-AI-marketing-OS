import { Injectable } from '@nestjs/common';
import type { BrandProfileMetadata, CrawledPage } from '../types/brand-profile';
import { absoluteUrl, load } from './html-utils';

@Injectable()
export class MetadataExtractor {
  extract(pages: CrawledPage[]): BrandProfileMetadata {
    const home = pages[0];
    if (!home) {
      return this.empty();
    }
    const $ = load(home.html);
    const meta = (name: string) =>
      $(`meta[name="${name}"]`).attr('content') ||
      $(`meta[property="${name}"]`).attr('content') ||
      null;

    const title = $('title').first().text().trim() || meta('og:title') || null;
    const description = meta('description') || meta('og:description') || null;
    const ogImage = absoluteUrl(home.url, meta('og:image') ?? undefined);
    const favicon = absoluteUrl(
      home.url,
      $('link[rel~="icon"]').attr('href') ??
        $('link[rel="shortcut icon"]').attr('href') ??
        '/favicon.ico',
    );
    const twitterHandle =
      meta('twitter:site') || meta('twitter:creator') || null;
    const language = $('html').attr('lang')?.split('-')[0] ?? null;
    const canonicalUrl = absoluteUrl(home.url, $('link[rel="canonical"]').attr('href'));
    const themeColor = meta('theme-color');

    return {
      title,
      description,
      ogImage,
      ogType: meta('og:type'),
      twitterHandle,
      favicon,
      language,
      canonicalUrl,
      themeColor,
    };
  }

  private empty(): BrandProfileMetadata {
    return {
      title: null,
      description: null,
      ogImage: null,
      ogType: null,
      twitterHandle: null,
      favicon: null,
      language: null,
      canonicalUrl: null,
      themeColor: null,
    };
  }
}
