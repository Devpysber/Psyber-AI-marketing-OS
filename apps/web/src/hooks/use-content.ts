'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { contentApi, type GenerateContentBody } from '@/lib/api/content';
import type {
  ContentChannel,
  ContentGeneration,
  ContentGenerationStatus,
} from '@/lib/api/types';

export const contentKeys = {
  all: (brandId: string) => ['content', brandId] as const,
  list: (brandId: string, filter?: Record<string, unknown>) =>
    ['content', brandId, 'list', filter ?? {}] as const,
  detail: (brandId: string, id: string) => ['content', brandId, 'detail', id] as const,
};

export function useContentList(
  brandId: string | null,
  filter?: { channel?: ContentChannel; status?: ContentGenerationStatus; take?: number },
) {
  return useQuery({
    queryKey: contentKeys.list(brandId ?? 'none', filter),
    queryFn: () => contentApi.list(brandId!, filter),
    enabled: !!brandId,
  });
}

export function useContent(brandId: string | null, id: string | null) {
  return useQuery({
    queryKey: brandId && id ? contentKeys.detail(brandId, id) : ['content', 'noop'],
    queryFn: () => contentApi.get(brandId!, id!),
    enabled: !!brandId && !!id,
  });
}

export function useGenerateContent(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: GenerateContentBody) => contentApi.generate(brandId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: contentKeys.all(brandId) }),
  });
}

export function useUpdateContent(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<ContentGeneration> }) =>
      contentApi.update(brandId, id, body),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: contentKeys.all(brandId) });
      qc.invalidateQueries({ queryKey: contentKeys.detail(brandId, vars.id) });
    },
  });
}

export function useDeleteContent(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => contentApi.remove(brandId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: contentKeys.all(brandId) }),
  });
}

export function useApproveContent(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => contentApi.approve(brandId, id),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: contentKeys.all(brandId) });
      qc.invalidateQueries({ queryKey: contentKeys.detail(brandId, id) });
    },
  });
}

export function useUnapproveContent(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => contentApi.unapprove(brandId, id),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: contentKeys.all(brandId) });
      qc.invalidateQueries({ queryKey: contentKeys.detail(brandId, id) });
    },
  });
}

export function useScheduleContent(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { scheduledAt: string; socialAccountId?: string } }) =>
      contentApi.schedule(brandId, id, body),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: contentKeys.all(brandId) });
      qc.invalidateQueries({ queryKey: contentKeys.detail(brandId, vars.id) });
    },
  });
}

export function useUnscheduleContent(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => contentApi.unschedule(brandId, id),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: contentKeys.all(brandId) });
      qc.invalidateQueries({ queryKey: contentKeys.detail(brandId, id) });
    },
  });
}
