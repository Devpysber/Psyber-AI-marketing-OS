import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiKind } from '@prisma/client';
import { OpenAIProvider } from './openai.provider';

const chatCreate = jest.fn();
const imagesGenerate = jest.fn();
jest.mock('openai', () =>
  jest.fn().mockImplementation(() => ({
    chat: { completions: { create: (...a: unknown[]) => chatCreate(...a) } },
    images: { generate: (...a: unknown[]) => imagesGenerate(...a) },
  })),
);

const cfg = (key?: string): ConfigService =>
  ({ get: () => key }) as unknown as ConfigService;

describe('OpenAIProvider', () => {
  beforeEach(() => {
    chatCreate.mockReset();
    imagesGenerate.mockReset();
  });

  it('supports text + image, not video', () => {
    const p = new OpenAIProvider(cfg('k'));
    expect(p.supports(AiKind.TEXT)).toBe(true);
    expect(p.supports(AiKind.IMAGE)).toBe(true);
    expect(p.supports(AiKind.VIDEO)).toBe(false);
  });

  it('generateText returns content + usage', async () => {
    chatCreate.mockResolvedValue({
      choices: [{ message: { content: 'hi back' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 3, completion_tokens: 2 },
    });
    const p = new OpenAIProvider(cfg('k'));
    const out = await p.generateText({ model: 'gpt-4o-mini', prompt: 'hi' });
    expect(out.text).toBe('hi back');
    expect(out.tokensInput).toBe(3);
    expect(out.tokensOutput).toBe(2);
  });

  it('generateImage returns image data', async () => {
    imagesGenerate.mockResolvedValue({
      data: [{ url: 'https://img/x.png' }],
    });
    const p = new OpenAIProvider(cfg('k'));
    const out = await p.generateImage({ model: 'gpt-image-1', prompt: 'cat' });
    expect(out.images[0]?.url).toBe('https://img/x.png');
  });

  it('generateVideo not supported', async () => {
    const p = new OpenAIProvider(cfg('k'));
    await expect(p.generateVideo({ model: 'x', prompt: 'y' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
