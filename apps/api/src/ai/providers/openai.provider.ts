import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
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
export class OpenAIProvider implements AIProvider {
  readonly key = ProviderEnum.OPENAI;
  private readonly logger = new Logger(OpenAIProvider.name);
  private readonly client: OpenAI | null;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('OPENAI_API_KEY');
    this.client = apiKey ? new OpenAI({ apiKey }) : null;
  }

  supports(kind: AiKind): boolean {
    return kind === AiKind.TEXT || kind === AiKind.IMAGE;
  }

  async generateText(req: TextGenerationRequest): Promise<TextGenerationResponse> {
    this.assertReady();
    const res = await this.client!.chat.completions.create({
      model: req.model,
      temperature: req.temperature,
      top_p: req.topP,
      max_tokens: req.maxTokens,
      stop: req.stop,
      messages: [
        ...(req.systemPrompt ? [{ role: 'system' as const, content: req.systemPrompt }] : []),
        { role: 'user' as const, content: req.prompt },
      ],
    });
    const choice = res.choices[0];
    return {
      text: choice?.message?.content ?? '',
      finishReason: choice?.finish_reason ?? null,
      tokensInput: res.usage?.prompt_tokens ?? null,
      tokensOutput: res.usage?.completion_tokens ?? null,
      costCents: null,
      raw: res,
    };
  }

  async generateImage(req: ImageGenerationRequest): Promise<ImageGenerationResponse> {
    this.assertReady();
    const res = await this.client!.images.generate({
      model: req.model,
      prompt: req.prompt,
      n: req.count ?? 1,
      size: (req.size as never) ?? '1024x1024',
      quality: (req.quality as never) ?? 'standard',
    });
    const images = (res.data ?? []).map((d) => ({
      url: d.url ?? undefined,
      base64: d.b64_json ?? undefined,
      mimeType: 'image/png',
    }));
    return { images, tokensInput: null, tokensOutput: null, costCents: null, raw: res };
  }

  async generateVideo(_req: VideoGenerationRequest): Promise<VideoGenerationResponse> {
    throw new BadRequestException('openai video generation not supported');
  }

  private assertReady(): void {
    if (!this.client) throw new BadRequestException('openai api key not configured');
  }
}
