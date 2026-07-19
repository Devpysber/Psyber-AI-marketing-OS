import { ContentChannel } from '@prisma/client';
import { ContentComposer } from './content-composer';

const brand = {
  name: 'Acme',
  domain: 'acme.com',
  industry: 'SaaS',
  description: 'Marketing automation for SMBs',
  voice: {
    tone: 'Friendly + confident',
    style: 'Conversational',
    personality: 'Helpful',
    doList: ['use plain language'],
    dontList: ['use jargon'],
  },
  intelligence: {
    metadataDescription: 'AI marketing OS',
    services: ['SEO', 'Email', 'Social'],
    keywords: ['automation', 'platform'],
    toneDominant: 'professional',
  },
};

describe('ContentComposer', () => {
  const c = new ContentComposer();

  it('embeds brand, voice, intelligence, channel rules in system prompt', () => {
    const out = c.compose({
      brand,
      channel: ContentChannel.LINKEDIN_POST,
      userPrompt: 'Launch our new dashboard.',
    });
    expect(out.systemPrompt).toContain('Brand: Acme');
    expect(out.systemPrompt).toContain('Tone: Friendly + confident');
    expect(out.systemPrompt).toContain('Top keywords: automation, platform');
    expect(out.systemPrompt).toContain('Channel: LINKEDIN_POST');
    expect(out.systemPrompt).toContain('Max characters: 3000');
  });

  it('interpolates template variables', () => {
    const out = c.compose({
      brand,
      channel: ContentChannel.INSTAGRAM_POST,
      userPrompt: 'Hype our launch.',
      template: {
        systemPrompt: 'Match brand persona exactly.',
        promptTemplate: 'Write an IG post for {{BRAND_NAME}} about: {{USER_PROMPT}}. Audience: {{AUDIENCE}}.',
      },
      variables: { AUDIENCE: 'founders' },
    });
    expect(out.userPrompt).toContain('Write an IG post for Acme about: Hype our launch.');
    expect(out.userPrompt).toContain('Audience: founders.');
    expect(out.systemPrompt).toContain('Match brand persona exactly.');
  });

  it('falls back to plain user prompt without template', () => {
    const out = c.compose({
      brand,
      channel: ContentChannel.FACEBOOK_POST,
      userPrompt: 'Announce sale',
    });
    expect(out.userPrompt).toContain('User request:\nAnnounce sale');
  });

  it('omits voice block when missing', () => {
    const out = c.compose({
      brand: { ...brand, voice: null },
      channel: ContentChannel.EMAIL,
      userPrompt: 'p',
    });
    expect(out.systemPrompt).not.toContain('## Brand Voice');
  });
});
