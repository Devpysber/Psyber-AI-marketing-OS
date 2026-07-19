import { Injectable } from '@nestjs/common';
import type { BrandProfileKeyword, CrawledPage } from '../types/brand-profile';
import { load, visibleText } from './html-utils';

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does',
  'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these',
  'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
  'my', 'your', 'his', 'its', 'our', 'their', 'as', 'so', 'not', 'no', 'yes', 'from', 'up',
  'down', 'out', 'over', 'about', 'into', 'than', 'then', 'when', 'where', 'how', 'why',
  'what', 'who', 'which', 'all', 'any', 'some', 'each', 'one', 'two', 'three', 'more', 'most',
  'much', 'many', 'few', 'just', 'also', 'only', 'very', 'too', 'us', 'use', 'used', 'using',
]);

@Injectable()
export class KeywordsExtractor {
  extract(pages: CrawledPage[]): BrandProfileKeyword[] {
    const docFreq = new Map<string, number>();
    const docs: Map<string, number>[] = [];

    for (const page of pages) {
      const $ = load(page.html);
      const text = visibleText($);
      const meta = ($('meta[name="keywords"]').attr('content') ?? '').toLowerCase();
      const tokens = this.tokenize(`${meta} ${text}`);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      docs.push(tf);
      for (const t of tf.keys()) docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
    }

    if (docs.length === 0) return [];

    const N = docs.length;
    const scores = new Map<string, number>();
    for (const doc of docs) {
      for (const [term, tf] of doc.entries()) {
        const df = docFreq.get(term) ?? 1;
        const idf = Math.log((1 + N) / (1 + df)) + 1;
        scores.set(term, (scores.get(term) ?? 0) + tf * idf);
      }
    }

    return [...scores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([term, score]) => ({ term, score: Number(score.toFixed(3)) }));
  }

  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && t.length <= 30 && !STOPWORDS.has(t) && !/^\d+$/.test(t));
  }
}
