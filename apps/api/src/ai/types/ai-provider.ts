import { AiKind, AiProvider } from '@prisma/client';

export interface TextGenerationRequest {
  model: string;
  prompt: string;
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stop?: string[];
  metadata?: Record<string, unknown>;
}

export interface TextGenerationResponse {
  text: string;
  finishReason: string | null;
  tokensInput: number | null;
  tokensOutput: number | null;
  costCents: number | null;
  raw?: unknown;
}

export interface ImageGenerationRequest {
  model: string;
  prompt: string;
  negativePrompt?: string;
  size?: string;
  count?: number;
  quality?: 'standard' | 'hd';
  aspectRatio?: string;
  seed?: number;
  metadata?: Record<string, unknown>;
}

export interface ImageGenerationResponse {
  images: Array<{ url?: string; base64?: string; mimeType: string }>;
  tokensInput: number | null;
  tokensOutput: number | null;
  costCents: number | null;
  raw?: unknown;
}

export interface VideoGenerationRequest {
  model: string;
  prompt: string;
  durationSec?: number;
  resolution?: string;
  aspectRatio?: string;
  seed?: number;
  metadata?: Record<string, unknown>;
}

export interface VideoGenerationResponse {
  videoUrl?: string;
  jobId?: string;
  status: 'COMPLETED' | 'QUEUED' | 'RUNNING';
  tokensInput: number | null;
  tokensOutput: number | null;
  costCents: number | null;
  raw?: unknown;
}

export interface AIProvider {
  readonly key: AiProvider;
  supports(kind: AiKind): boolean;
  generateText(req: TextGenerationRequest): Promise<TextGenerationResponse>;
  generateImage(req: ImageGenerationRequest): Promise<ImageGenerationResponse>;
  generateVideo(req: VideoGenerationRequest): Promise<VideoGenerationResponse>;
}

export const AI_PROVIDERS = Symbol('AI_PROVIDERS');
