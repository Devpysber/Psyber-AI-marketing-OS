import { Injectable } from '@nestjs/common';
import type { BrandProfileContact, CrawledPage } from '../types/brand-profile';
import { absoluteUrl, load, visibleText } from './html-utils';

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){1,3}\d{3,4}/g;

const SOCIAL_HOSTS: Array<{ key: string; host: RegExp }> = [
  { key: 'twitter', host: /(?:^|\.)twitter\.com$|(?:^|\.)x\.com$/i },
  { key: 'facebook', host: /(?:^|\.)facebook\.com$/i },
  { key: 'instagram', host: /(?:^|\.)instagram\.com$/i },
  { key: 'linkedin', host: /(?:^|\.)linkedin\.com$/i },
  { key: 'youtube', host: /(?:^|\.)youtube\.com$/i },
  { key: 'tiktok', host: /(?:^|\.)tiktok\.com$/i },
  { key: 'pinterest', host: /(?:^|\.)pinterest\.com$/i },
  { key: 'threads', host: /(?:^|\.)threads\.net$/i },
  { key: 'github', host: /(?:^|\.)github\.com$/i },
];

@Injectable()
export class ContactExtractor {
  extract(pages: CrawledPage[]): BrandProfileContact {
    const emails = new Set<string>();
    const phones = new Set<string>();
    const addresses = new Set<string>();
    const socialUrls: Record<string, string> = {};

    for (const page of pages) {
      const $ = load(page.html);
      const body = visibleText($);

      for (const m of body.match(EMAIL_RE) ?? []) {
        const norm = m.toLowerCase();
        if (!norm.endsWith('.png') && !norm.endsWith('.jpg')) emails.add(norm);
      }

      $('a[href^="mailto:"]').each((_, el) => {
        const href = $(el).attr('href') ?? '';
        const e = href.replace(/^mailto:/i, '').split('?')[0];
        if (e) emails.add(e.toLowerCase());
      });

      $('a[href^="tel:"]').each((_, el) => {
        const v = ($(el).attr('href') ?? '').replace(/^tel:/i, '').trim();
        if (v) phones.add(v);
      });

      for (const m of body.match(PHONE_RE) ?? []) {
        const digits = m.replace(/\D/g, '');
        if (digits.length >= 7 && digits.length <= 15) phones.add(m.trim());
      }

      $('[itemtype*="PostalAddress"], address, .address').each((_, el) => {
        const text = $(el).text().replace(/\s+/g, ' ').trim();
        if (text.length > 6 && text.length < 200) addresses.add(text);
      });

      $('a[href]').each((_, el) => {
        const href = absoluteUrl(page.url, $(el).attr('href'));
        if (!href) return;
        try {
          const u = new URL(href);
          for (const { key, host } of SOCIAL_HOSTS) {
            if (!socialUrls[key] && host.test(u.hostname)) {
              socialUrls[key] = href;
            }
          }
        } catch {
          // ignore
        }
      });
    }

    return {
      emails: Array.from(emails).slice(0, 20),
      phones: Array.from(phones).slice(0, 20),
      addresses: Array.from(addresses).slice(0, 10),
      socialUrls,
    };
  }
}
