'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { socialApi } from '@/lib/api/social';

export function useSocialAccounts(brandId: string | null) {
  return useQuery({
    queryKey: ['social', brandId ?? 'none'],
    queryFn: () => socialApi.list(brandId!),
    enabled: !!brandId,
  });
}

export function useDisconnectSocial(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => socialApi.disconnect(brandId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social', brandId] }),
  });
}
