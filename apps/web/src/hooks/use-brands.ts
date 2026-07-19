'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { brandsApi } from '@/lib/api/brands';
import type { Brand } from '@/lib/api/types';

export const brandsKeys = {
  all: ['brands'] as const,
  detail: (id: string) => ['brands', id] as const,
};

export function useBrands() {
  return useQuery({ queryKey: brandsKeys.all, queryFn: brandsApi.list });
}

export function useBrand(id: string | null) {
  return useQuery({
    queryKey: id ? brandsKeys.detail(id) : ['brands', 'noop'],
    queryFn: () => brandsApi.get(id!),
    enabled: !!id,
  });
}

export function useCreateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: brandsApi.create,
    onSuccess: () => qc.invalidateQueries({ queryKey: brandsKeys.all }),
  });
}

export function useUpdateBrand(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Brand>) => brandsApi.update(id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: brandsKeys.all });
      qc.invalidateQueries({ queryKey: brandsKeys.detail(id) });
    },
  });
}

export function useDeleteBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => brandsApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: brandsKeys.all }),
  });
}
