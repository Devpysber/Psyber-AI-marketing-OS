'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { crmApi } from '@/lib/api/crm';
import type { Lead } from '@/lib/api/types';

export function useLeads(brandId: string | null, params?: { status?: string; take?: number }) {
  return useQuery({
    queryKey: ['leads', brandId ?? 'none', params ?? {}],
    queryFn: () => crmApi.listLeads(brandId!, params),
    enabled: !!brandId,
  });
}

export function useUpdateLead(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<Lead> }) =>
      crmApi.updateLead(brandId, id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leads', brandId] }),
  });
}
