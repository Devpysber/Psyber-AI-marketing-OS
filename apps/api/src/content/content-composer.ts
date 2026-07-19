import { Injectable } from '@nestjs/common';
import type { ContentChannel } from '@prisma/client';
import { CHANNEL_RULES } from './channel-rules';

export interface BrandContext {
  name: string;
  domain: string | null;
  industry: string | null;
  description: string | null;
  voice?: {
    tone: string | null;
    style: string | null;
    personality: string | null;
    doList: string[];
    dontList: string[];
  } | null;
  intelligence?: {
    metadataDescription: string | null;
    services: string[];
    keywords: string[];
    toneDominant: string | null;
  } | null;
}

export interface ComposeInput {
  brand: BrandContext;
  channel: ContentChannel;
  userPrompt: string;
  template?: {
    systemPrompt: string | null;
    promptTemplate: string;
  } | null;
  variables?: Record<string, string>;
}

export interface ComposedPrompt {
  systemPrompt: string;
  userPrompt: string;
}

@Injectable()
export class ContentComposer {
  compose(input: ComposeInput): ComposedPrompt {
    const rule = CHANNEL_RULES[input.channel];
    const brandBlock = this.renderBrandBlock(input.brand);
    const voiceBlock = this.renderVoiceBlock(input.brand);
    const intelBlock = this.renderIntelligenceBlock(input.brand);
    const channelBlock = this.renderChannelBlock(input.channel);

    const systemPrompt = [
      'You are an expert marketing copywriter who writes for a specific brand.',
      'Stay strictly on-brand. Never invent facts, claims, products, or pricing.',
      'If information is missing, ask one clarifying question instead of guessing.',
      brandBlock,
      voiceBlock,
      intelBlock,
      channelBlock,
      input.template?.systemPrompt ?? '',
    ]
      .filter((s) => s.trim().length > 0)
      .join('\n\n');

    const renderedTemplate = input.template
      ? this.interpolate(input.template.promptTemplate, {
          USER_PROMPT: input.userPrompt,
          BRAND_NAME: input.brand.name,
          CHANNEL: input.channel,
          ...input.variables,
        })
      : null;

    const userPrompt = [
      renderedTemplate ?? `User request:\n${input.userPrompt}`,
      `Output format: produce only the ${rule.description} content. Do not add commentary or labels unless the channel explicitly requires labeled sections.`,
      `Hard limit: ${rule.maxChars} characters.`,
    ].join('\n\n');

    return { systemPrompt, userPrompt };
  }

  private renderBrandBlock(brand: BrandContext): string {
    const parts = [
      `Brand: ${brand.name}`,
      brand.domain ? `Domain: ${brand.domain}` : '',
      brand.industry ? `Industry: ${brand.industry}` : '',
      brand.description ? `About: ${brand.description}` : '',
    ].filter(Boolean);
    return `## Brand\n${parts.join('\n')}`;
  }

  private renderVoiceBlock(brand: BrandContext): string {
    if (!brand.voice) return '';
    const v = brand.voice;
    const lines: string[] = [];
    if (v.tone) lines.push(`Tone: ${v.tone}`);
    if (v.style) lines.push(`Style: ${v.style}`);
    if (v.personality) lines.push(`Personality: ${v.personality}`);
    if (v.doList.length) lines.push(`Do: ${v.doList.join('; ')}`);
    if (v.dontList.length) lines.push(`Don't: ${v.dontList.join('; ')}`);
    return lines.length ? `## Brand Voice\n${lines.join('\n')}` : '';
  }

  private renderIntelligenceBlock(brand: BrandContext): string {
    const i = brand.intelligence;
    if (!i) return '';
    const lines: string[] = [];
    if (i.metadataDescription) lines.push(`Site description: ${i.metadataDescription}`);
    if (i.services.length) lines.push(`Services: ${i.services.slice(0, 12).join(', ')}`);
    if (i.keywords.length) lines.push(`Top keywords: ${i.keywords.slice(0, 10).join(', ')}`);
    if (i.toneDominant) lines.push(`Detected site tone: ${i.toneDominant}`);
    return lines.length ? `## Brand Intelligence (auto-derived)\n${lines.join('\n')}` : '';
  }

  private renderChannelBlock(channel: ContentChannel): string {
    const r = CHANNEL_RULES[channel];
    const lines = [
      `## Channel: ${channel}`,
      `Format: ${r.format}`,
      `Max characters: ${r.maxChars}`,
      r.maxHashtags > 0 ? `Max hashtags: ${r.maxHashtags}` : 'No hashtags.',
      'Guidelines:',
      ...r.guidelines.map((g) => `- ${g}`),
    ];
    return lines.join('\n');
  }

  private interpolate(template: string, vars: Record<string, string>): string {
    return template.replace(/\{\{\s*([A-Z0-9_]+)\s*\}\}/g, (_, key: string) => vars[key] ?? '');
  }
}
