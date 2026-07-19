import { api } from './client';
import type {
  AiProviderKey,
  ContentChannel,
  ContentGeneration,
  ContentGenerationStatus,
} from './types';

export interface GenerateContentBody {
  channel: ContentChannel;
  provider: AiProviderKey;
  model: string;
  userPrompt: string;
  templateId?: string;
  variables?: Record<string, string>;
  maxTokens?: number;
  temperature?: number;
}

export const contentApi = {
  list: (brandId: string, params?: { channel?: ContentChannel; status?: ContentGenerationStatus; take?: number }) =>
    api.get<ContentGeneration[]>(`/brands/${brandId}/content`, {
      query: { channel: params?.channel, status: params?.status, take: params?.take },
    }),
  get: (brandId: string, id: string) =>
    api.get<ContentGeneration>(`/brands/${brandId}/content/${id}`),
  generate: (brandId: string, body: GenerateContentBody) =>
    api.post<ContentGeneration>(`/brands/${brandId}/content/generate`, body),
  update: (brandId: string, id: string, body: Partial<ContentGeneration>) =>
    api.patch<ContentGeneration>(`/brands/${brandId}/content/${id}`, body),
  remove: (brandId: string, id: string) =>
    api.delete<void>(`/brands/${brandId}/content/${id}`),
  approve: (brandId: string, id: string) =>
    api.post<ContentGeneration>(`/brands/${brandId}/content/${id}/approve`),
  unapprove: (brandId: string, id: string) =>
    api.post<ContentGeneration>(`/brands/${brandId}/content/${id}/unapprove`),
  schedule: (brandId: string, id: string, body: { scheduledAt: string; socialAccountId?: string }) =>
    api.post<ContentGeneration>(`/brands/${brandId}/content/${id}/schedule`, body),
  unschedule: (brandId: string, id: string) =>
    api.post<ContentGeneration>(`/brands/${brandId}/content/${id}/unschedule`),
};
