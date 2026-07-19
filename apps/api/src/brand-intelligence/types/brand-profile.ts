export interface BrandProfileMetadata {
  title: string | null;
  description: string | null;
  ogImage: string | null;
  ogType: string | null;
  twitterHandle: string | null;
  favicon: string | null;
  language: string | null;
  canonicalUrl: string | null;
  themeColor: string | null;
}

export interface BrandProfileProduct {
  name: string;
  url: string | null;
  description: string | null;
  imageUrl: string | null;
  price: string | null;
}

export interface BrandProfileContact {
  emails: string[];
  phones: string[];
  addresses: string[];
  socialUrls: Record<string, string>;
}

export interface BrandProfileKeyword {
  term: string;
  score: number;
}

export type BrandToneCategory =
  | 'formal'
  | 'casual'
  | 'professional'
  | 'playful'
  | 'authoritative'
  | 'friendly';

export interface BrandProfileTone {
  dominant: BrandToneCategory;
  scores: Record<BrandToneCategory, number>;
  sampleSentences: string[];
}

export interface BrandProfile {
  url: string;
  fetchedAt: string;
  pagesCrawled: string[];
  metadata: BrandProfileMetadata;
  services: string[];
  products: BrandProfileProduct[];
  contact: BrandProfileContact;
  keywords: BrandProfileKeyword[];
  tone: BrandProfileTone;
  warnings: string[];
}

export interface CrawledPage {
  url: string;
  status: number;
  html: string;
  fetchedAt: string;
}
