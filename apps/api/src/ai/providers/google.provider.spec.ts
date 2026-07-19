import { ConfigService } from '@nestjs/config';
import { AiKind } from '@prisma/client';
import { GoogleProvider } from './google.provider';

const generateContent = jest.fn();
const generateImages = jest.fn();
const generateVideos = jest.fn();
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: (...a: unknown[]) => generateContent(...a),
      generateImages: (...a: unknown[]) => generateImages(...a),
      generateVideos: (...a: unknown[]) => generateVideos(...a),
    },
  })),
}));

const cfg = (key?: string): ConfigService =>
  ({ get: () => key }) as unknown as ConfigService;

describe('GoogleProvider', () => {
  beforeEach(() => {
    generateContent.mockReset();
    generateImages.mockReset();
    generateVideos.mockReset();
  });

  it('supports all three kinds', () => {
    const p = new GoogleProvider(cfg('k'));
    expect(p.supports(AiKind.TEXT)).toBe(true);
    expect(p.supports(AiKind.IMAGE)).toBe(true);
    expect(p.supports(AiKind.VIDEO)).toBe(true);
  });

  it('generateText returns text + tokens', async () => {
    generateContent.mockResolvedValue({
      text: 'hello',
      candidates: [{ finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 },
    });
    const p = new GoogleProvider(cfg('k'));
    const out = await p.generateText({ model: 'gemini-2.0-flash', prompt: 'hi' });
    expect(out.text).toBe('hello');
    expect(out.tokensInput).toBe(4);
  });

  it('generateImage maps generatedImages', async () => {
    generateImages.mockResolvedValue({
      generatedImages: [{ image: { imageBytes: 'b64data', mimeType: 'image/png' } }],
    });
    const p = new GoogleProvider(cfg('k'));
    const out = await p.generateImage({ model: 'imagen-3.0-generate-001', prompt: 'cat' });
    expect(out.images[0]?.base64).toBe('b64data');
  });

  it('generateVideo returns RUNNING when op not done', async () => {
    generateVideos.mockResolvedValue({ name: 'op-1', done: false });
    const p = new GoogleProvider(cfg('k'));
    const out = await p.generateVideo({ model: 'veo-3.0-generate-001', prompt: 'cinema' });
    expect(out.status).toBe('RUNNING');
    expect(out.jobId).toBe('op-1');
  });

  it('generateVideo returns COMPLETED with uri when done', async () => {
    generateVideos.mockResolvedValue({
      name: 'op-1',
      done: true,
      response: { generatedVideos: [{ video: { uri: 'https://v/1.mp4' } }] },
    });
    const p = new GoogleProvider(cfg('k'));
    const out = await p.generateVideo({ model: 'veo-3.0-generate-001', prompt: 'cinema' });
    expect(out.status).toBe('COMPLETED');
    expect(out.videoUrl).toBe('https://v/1.mp4');
  });
});
