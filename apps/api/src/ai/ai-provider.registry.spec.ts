import { BadRequestException } from '@nestjs/common';
import { AiKind, AiProvider as P } from '@prisma/client';
import { AIProviderRegistry } from './ai-provider.registry';
import type { AIProvider } from './types/ai-provider';

const mkProvider = (key: P, kinds: AiKind[]): AIProvider =>
  ({
    key,
    supports: (k: AiKind) => kinds.includes(k),
    generateText: jest.fn(),
    generateImage: jest.fn(),
    generateVideo: jest.fn(),
  }) as never;

describe('AIProviderRegistry', () => {
  const openai = mkProvider(P.OPENAI, [AiKind.TEXT, AiKind.IMAGE]);
  const anthropic = mkProvider(P.ANTHROPIC, [AiKind.TEXT]);
  const google = mkProvider(P.GOOGLE, [AiKind.TEXT, AiKind.IMAGE, AiKind.VIDEO]);
  const registry = new AIProviderRegistry([openai, anthropic, google]);

  it('get returns provider by key', () => {
    expect(registry.get(P.OPENAI)).toBe(openai);
  });

  it('get throws for unregistered key', () => {
    const empty = new AIProviderRegistry([]);
    expect(() => empty.get(P.OPENAI)).toThrow(BadRequestException);
  });

  it('getForKind throws when kind unsupported', () => {
    expect(() => registry.getForKind(P.ANTHROPIC, AiKind.IMAGE)).toThrow(BadRequestException);
  });

  it('getForKind passes when supported', () => {
    expect(registry.getForKind(P.GOOGLE, AiKind.VIDEO)).toBe(google);
  });

  it('list reports kinds per provider', () => {
    const out = registry.list();
    const anth = out.find((p) => p.key === P.ANTHROPIC);
    expect(anth?.kinds).toEqual([AiKind.TEXT]);
    const goog = out.find((p) => p.key === P.GOOGLE);
    expect(goog?.kinds).toEqual([AiKind.TEXT, AiKind.IMAGE, AiKind.VIDEO]);
  });
});
