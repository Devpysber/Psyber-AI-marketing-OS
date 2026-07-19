import type { AiProviderKey, ContentChannel } from '@/lib/api/types';

export const CHANNEL_OPTIONS: { value: ContentChannel; label: string }[] = [
  { value: 'FACEBOOK_POST', label: 'Facebook Post' },
  { value: 'INSTAGRAM_POST', label: 'Instagram Post' },
  { value: 'LINKEDIN_POST', label: 'LinkedIn Post' },
  { value: 'BLOG', label: 'Blog' },
  { value: 'AD_COPY', label: 'Ad Copy' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'WHATSAPP_CAMPAIGN', label: 'WhatsApp Campaign' },
];

export const PROVIDER_OPTIONS: { value: AiProviderKey; label: string; defaultModel: string }[] = [
  { value: 'ANTHROPIC', label: 'Anthropic Claude', defaultModel: 'claude-sonnet-4-6' },
  { value: 'OPENAI', label: 'OpenAI', defaultModel: 'gpt-4o-mini' },
  { value: 'GOOGLE', label: 'Google Gemini', defaultModel: 'gemini-2.0-flash' },
];
