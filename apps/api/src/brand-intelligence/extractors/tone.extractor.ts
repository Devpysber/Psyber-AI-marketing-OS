import { Injectable } from '@nestjs/common';
import type { BrandProfileTone, BrandToneCategory, CrawledPage } from '../types/brand-profile';
import { load, visibleText } from './html-utils';

const LEXICON: Record<BrandToneCategory, string[]> = {
  formal: [
    'pursuant', 'hereby', 'whereas', 'aforementioned', 'esteemed', 'distinguished',
    'rigorous', 'compliance', 'governance', 'regulation',
  ],
  casual: [
    'hey', 'awesome', 'cool', 'yeah', 'wanna', 'gonna', "let's", 'check out',
    'super', 'easy', 'simple',
  ],
  professional: [
    'expertise', 'solution', 'strategy', 'enterprise', 'industry', 'partnership',
    'consulting', 'optimize', 'platform', 'scalable', 'delivery',
  ],
  playful: [
    'fun', 'love', 'happy', 'wow', 'amazing', 'magic', 'delight', 'play',
    'joy', 'celebrate', 'sparkle',
  ],
  authoritative: [
    'leader', 'pioneer', 'proven', 'trusted', 'leading', 'best-in-class', 'award',
    'authority', 'definitive', 'unmatched',
  ],
  friendly: [
    'help', 'support', 'together', 'community', 'welcome', 'family', 'team',
    'care', 'partner', 'friendly',
  ],
};

@Injectable()
export class ToneExtractor {
  extract(pages: CrawledPage[]): BrandProfileTone {
    const scores: Record<BrandToneCategory, number> = {
      formal: 0,
      casual: 0,
      professional: 0,
      playful: 0,
      authoritative: 0,
      friendly: 0,
    };

    const samples: string[] = [];
    let totalWords = 0;

    for (const page of pages) {
      const $ = load(page.html);
      const text = visibleText($).toLowerCase();
      const words = text.split(/\s+/);
      totalWords += words.length;

      for (const cat of Object.keys(scores) as BrandToneCategory[]) {
        for (const term of LEXICON[cat]) {
          const count = this.countOccurrences(text, term);
          scores[cat] += count;
        }
      }

      $('h1, h2, p').each((_, el) => {
        const t = $(el).text().replace(/\s+/g, ' ').trim();
        if (t.length > 30 && t.length < 220 && samples.length < 5) samples.push(t);
      });
    }

    const normalized: Record<BrandToneCategory, number> = { ...scores };
    if (totalWords > 0) {
      for (const k of Object.keys(scores) as BrandToneCategory[]) {
        normalized[k] = Number((scores[k] / Math.max(1, totalWords / 1000)).toFixed(3));
      }
    }

    const dominant = (Object.entries(normalized).sort((a, b) => b[1] - a[1])[0]?.[0] ??
      'professional') as BrandToneCategory;

    return { dominant, scores: normalized, sampleSentences: samples };
  }

  private countOccurrences(haystack: string, needle: string): number {
    if (!needle) return 0;
    let count = 0;
    let idx = 0;
    while ((idx = haystack.indexOf(needle, idx)) !== -1) {
      count++;
      idx += needle.length;
    }
    return count;
  }
}
