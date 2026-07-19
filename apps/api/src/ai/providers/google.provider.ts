import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { AiKind, AiProvider as ProviderEnum } from '@prisma/client';
import type {
  AIProvider,
  ImageGenerationRequest,
  ImageGenerationResponse,
  TextGenerationRequest,
  TextGenerationResponse,
  VideoGenerationRequest,
  VideoGenerationResponse,
} from '../types/ai-provider';

@Injectable()
export class GoogleProvider implements AIProvider {
  readonly key = ProviderEnum.GOOGLE;
  private readonly logger = new Logger(GoogleProvider.name);
  private readonly client: GoogleGenAI | null;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('GOOGLE_API_KEY');
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;
  }

  supports(kind: AiKind): boolean {
    return kind === AiKind.TEXT || kind === AiKind.IMAGE || kind === AiKind.VIDEO;
  }

  async generateText(req: TextGenerationRequest): Promise<TextGenerationResponse> {
    this.assertReady();
    const res = await this.client!.models.generateContent({
      model: req.model,
      contents: req.prompt,
      config: {
        systemInstruction: req.systemPrompt,
        temperature: req.temperature,
        topP: req.topP,
        maxOutputTokens: req.maxTokens,
        stopSequences: req.stop,
      },
    });
    const text = res.text ?? '';
    const usage = res.usageMetadata;
    return {
      text,
      finishReason: res.candidates?.[0]?.finishReason ?? null,
      tokensInput: usage?.promptTokenCount ?? null,
      tokensOutput: usage?.candidatesTokenCount ?? null,
      costCents: null,
      raw: res,
    };
  }

  async generateImage(req: ImageGenerationRequest): Promise<ImageGenerationResponse> {
    this.assertReady();
    const res = await this.client!.models.generateImages({
      model: req.model,
      prompt: req.prompt,
      config: {
        numberOfImages: req.count ?? 1,
        aspectRatio: req.aspectRatio,
      },
    });
    const images = (res.generatedImages ?? []).map((g) => ({
      base64: g.image?.imageBytes,
      mimeType: g.image?.mimeType ?? 'image/png',
    }));
    return { images, tokensInput: null, tokensOutput: null, costCents: null, raw: res };
  }

  async generateVideo(req: VideoGenerationRequest): Promise<VideoGenerationResponse> {
    this.assertReady();
    const op = await this.client!.models.generateVideos({
      model: req.model,
      prompt: req.prompt,
      config: {
        aspectRatio: req.aspectRatio,
        durationSeconds: req.durationSec,
      },
    });
    return {
      jobId: op.name ?? undefined,
      status: op.done ? 'COMPLETED' : 'RUNNING',
      videoUrl: op.response?.generatedVideos?.[0]?.video?.uri,
      tokensInput: null,
      tokensOutput: null,
      costCents: null,
      raw: op,
    };
  }

  private assertReady(): void {
    if (!this.client) throw new BadRequestException('google api key not configured');
  }
}
