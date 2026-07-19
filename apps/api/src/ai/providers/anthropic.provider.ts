import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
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
export class AnthropicProvider implements AIProvider {
  readonly key = ProviderEnum.ANTHROPIC;
  private readonly logger = new Logger(AnthropicProvider.name);
  private readonly client: Anthropic | null;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('ANTHROPIC_API_KEY');
    this.client = apiKey ? new Anthropic({ apiKey }) : null;
  }

  supports(kind: AiKind): boolean {
    return kind === AiKind.TEXT;
  }

  async generateText(req: TextGenerationRequest): Promise<TextGenerationResponse> {
    this.assertReady();
    const res = await this.client!.messages.create({
      model: req.model,
      max_tokens: req.maxTokens ?? 1024,
      temperature: req.temperature,
      top_p: req.topP,
      system: req.systemPrompt,
      stop_sequences: req.stop,
      messages: [{ role: 'user', content: req.prompt }],
    });
    const text = res.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('');
    return {
      text,
      finishReason: res.stop_reason ?? null,
      tokensInput: res.usage?.input_tokens ?? null,
      tokensOutput: res.usage?.output_tokens ?? null,
      costCents: null,
      raw: res,
    };
  }

  async generateImage(_req: ImageGenerationRequest): Promise<ImageGenerationResponse> {
    throw new BadRequestException('anthropic image generation not supported');
  }

  async generateVideo(_req: VideoGenerationRequest): Promise<VideoGenerationResponse> {
    throw new BadRequestException('anthropic video generation not supported');
  }

  private assertReady(): void {
    if (!this.client) throw new BadRequestException('anthropic api key not configured');
  }
}
