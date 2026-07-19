import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiKind } from '@prisma/client';
import { AnthropicProvider } from './anthropic.provider';

const mockCreate = jest.fn();
jest.mock('@anthropic-ai/sdk', () =>
  jest.fn().mockImplementation(() => ({
    messages: { create: (...args: unknown[]) => mockCreate(...args) },
  })),
);

const cfg = (key?: string): ConfigService =>
  ({ get: () => key }) as unknown as ConfigService;

describe('AnthropicProvider', () => {
  beforeEach(() => mockCreate.mockReset());

  it('supports text only', () => {
    const p = new AnthropicProvider(cfg('k'));
    expect(p.supports(AiKind.TEXT)).toBe(true);
    expect(p.supports(AiKind.IMAGE)).toBe(false);
    expect(p.supports(AiKind.VIDEO)).toBe(false);
  });

  it('throws when api key missing', async () => {
    const p = new AnthropicProvider(cfg(undefined));
    await expect(
      p.generateText({ model: 'claude-opus-4-7', prompt: 'hi' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('generateText concatenates text blocks + usage', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: 'hello' }, { type: 'text', text: ' world' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 4, output_tokens: 2 },
    });
    const p = new AnthropicProvider(cfg('k'));
    const out = await p.generateText({
      model: 'claude-opus-4-7',
      prompt: 'hi',
      systemPrompt: 'be brief',
      maxTokens: 100,
    });
    expect(out.text).toBe('hello world');
    expect(out.finishReason).toBe('end_turn');
    expect(out.tokensInput).toBe(4);
    expect(out.tokensOutput).toBe(2);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'claude-opus-4-7',
        system: 'be brief',
        max_tokens: 100,
        messages: [{ role: 'user', content: 'hi' }],
      }),
    );
  });

  it('generateImage rejects with BadRequest', async () => {
    const p = new AnthropicProvider(cfg('k'));
    await expect(
      p.generateImage({ model: 'x', prompt: 'y' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('generateVideo rejects with BadRequest', async () => {
    const p = new AnthropicProvider(cfg('k'));
    await expect(
      p.generateVideo({ model: 'x', prompt: 'y' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
