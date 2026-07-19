import { ContentChannel } from '@prisma/client';

export interface ChannelRule {
  channel: ContentChannel;
  description: string;
  maxChars: number;
  maxHashtags: number;
  format: 'short' | 'long' | 'subject+body' | 'multi-variant';
  guidelines: string[];
}

export const CHANNEL_RULES: Record<ContentChannel, ChannelRule> = {
  FACEBOOK_POST: {
    channel: 'FACEBOOK_POST',
    description: 'Single Facebook feed post',
    maxChars: 500,
    maxHashtags: 5,
    format: 'short',
    guidelines: [
      'Lead with a hook in the first line.',
      'Keep paragraphs short for mobile reading.',
      'Include 1 clear call to action.',
    ],
  },
  INSTAGRAM_POST: {
    channel: 'INSTAGRAM_POST',
    description: 'Instagram feed caption',
    maxChars: 2200,
    maxHashtags: 30,
    format: 'short',
    guidelines: [
      'Open with an attention-grabbing hook.',
      'Use line breaks for visual rhythm.',
      'Place hashtags at the end or in a comment.',
      'Add relevant emoji sparingly.',
    ],
  },
  LINKEDIN_POST: {
    channel: 'LINKEDIN_POST',
    description: 'LinkedIn feed post',
    maxChars: 3000,
    maxHashtags: 5,
    format: 'short',
    guidelines: [
      'Professional but human tone.',
      'Lead with a strong first line that survives the "see more" cut.',
      'Use short paragraphs and structured insight.',
      'End with a question or CTA to encourage engagement.',
    ],
  },
  BLOG: {
    channel: 'BLOG',
    description: 'Long-form blog post',
    maxChars: 20000,
    maxHashtags: 0,
    format: 'long',
    guidelines: [
      'Include H1 title and 3–6 H2 sections.',
      'Write 800–1500 words unless specified.',
      'Optimize for primary keyword with natural placement.',
      'End with a clear CTA paragraph.',
    ],
  },
  AD_COPY: {
    channel: 'AD_COPY',
    description: 'Multi-variant ad copy (headlines + body)',
    maxChars: 2000,
    maxHashtags: 0,
    format: 'multi-variant',
    guidelines: [
      'Return 3 headline variants (≤40 chars each).',
      'Return 3 primary-text variants (≤90 chars each).',
      'Each variant must include a distinct value prop and CTA.',
      'Avoid superlatives that violate platform policies.',
    ],
  },
  EMAIL: {
    channel: 'EMAIL',
    description: 'Email message with subject and body',
    maxChars: 8000,
    maxHashtags: 0,
    format: 'subject+body',
    guidelines: [
      'Return SUBJECT and BODY sections clearly labeled.',
      'Subject must be ≤60 characters.',
      'Open with a personal hook in the first 100 characters.',
      'Single CTA, one action per email.',
    ],
  },
  WHATSAPP_CAMPAIGN: {
    channel: 'WHATSAPP_CAMPAIGN',
    description: 'WhatsApp broadcast message',
    maxChars: 1024,
    maxHashtags: 0,
    format: 'short',
    guidelines: [
      'Conversational, plain language.',
      'No links unless explicitly requested.',
      'Single clear CTA.',
      'Avoid all-caps and excessive punctuation.',
    ],
  },
};
