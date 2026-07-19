'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { crmApi, type CreateLeadBody } from '@/lib/api/crm';
import type { LeadStatus, LeadTaskStatus } from '@/lib/api/types';

const k = {
  pipeline: (b: string) => ['crm', b, 'pipeline'] as const,
  leads: (b: string, f?: unknown) => ['crm', b, 'leads', f ?? {}] as const,
  lead: (b: string, id: string) => ['crm', b, 'leads', id] as const,
  notes: (b: string, leadId: string) => ['crm', b, 'leads', leadId, 'notes'] as const,
  tasks: (b: string, leadId: string) => ['crm', b, 'leads', leadId, 'tasks'] as const,
};

export function usePipeline(brandId: string | null) {
  return useQuery({
    queryKey: brandId ? k.pipeline(brandId) : ['crm', 'noop'],
    queryFn: () => crmApi.pipeline(brandId!),
    enabled: !!brandId,
  });
}

export function useLeads(
  brandId: string | null,
  filter?: { status?: LeadStatus; stageId?: string; q?: string; take?: number },
) {
  return useQuery({
    queryKey: k.leads(brandId ?? 'none', filter),
    queryFn: () => crmApi.listLeads(brandId!, filter),
    enabled: !!brandId,
  });
}

export function useLead(brandId: string | null, id: string | null) {
  return useQuery({
    queryKey: brandId && id ? k.lead(brandId, id) : ['crm', 'noop'],
    queryFn: () => crmApi.getLead(brandId!, id!),
    enabled: !!brandId && !!id,
  });
}

export function useCreateLead(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateLeadBody) => crmApi.createLead(brandId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm', brandId] }),
  });
}

export function useUpdateLead(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<CreateLeadBody> }) =>
      crmApi.updateLead(brandId, id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm', brandId] }),
  });
}

export function useMoveStage(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { pipelineStageId?: string; status?: LeadStatus } }) =>
      crmApi.moveStage(brandId, id, body),
    onMutate: async ({ id, body }) => {
      await qc.cancelQueries({ queryKey: ['crm', brandId, 'leads'] });
      const previous = qc.getQueriesData({ queryKey: ['crm', brandId, 'leads'] });
      qc.setQueriesData<unknown>({ queryKey: ['crm', brandId, 'leads'] }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((l) =>
          (l as { id: string }).id === id
            ? { ...(l as object), pipelineStageId: body.pipelineStageId, status: body.status }
            : l,
        );
      });
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.previous.forEach(([key, value]) => qc.setQueryData(key, value));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['crm', brandId] }),
  });
}

export function useDeleteLead(brandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => crmApi.removeLead(brandId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm', brandId] }),
  });
}

export function useNotes(brandId: string | null, leadId: string | null) {
  return useQuery({
    queryKey: brandId && leadId ? k.notes(brandId, leadId) : ['crm', 'noop'],
    queryFn: () => crmApi.listNotes(brandId!, leadId!),
    enabled: !!brandId && !!leadId,
  });
}

export function useAddNote(brandId: string, leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => crmApi.addNote(brandId, leadId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: k.notes(brandId, leadId) }),
  });
}

export function useDeleteNote(brandId: string, leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (noteId: string) => crmApi.removeNote(brandId, leadId, noteId),
    onSuccess: () => qc.invalidateQueries({ queryKey: k.notes(brandId, leadId) }),
  });
}

export function useTasks(brandId: string | null, leadId: string | null) {
  return useQuery({
    queryKey: brandId && leadId ? k.tasks(brandId, leadId) : ['crm', 'noop'],
    queryFn: () => crmApi.listTasks(brandId!, leadId!),
    enabled: !!brandId && !!leadId,
  });
}

export function useAddTask(brandId: string, leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; description?: string; dueAt?: string }) =>
      crmApi.addTask(brandId, leadId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: k.tasks(brandId, leadId) }),
  });
}

export function useUpdateTask(brandId: string, leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: { status?: LeadTaskStatus; title?: string; dueAt?: string } }) =>
      crmApi.updateTask(brandId, leadId, taskId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: k.tasks(brandId, leadId) }),
  });
}

export function useDeleteTask(brandId: string, leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => crmApi.removeTask(brandId, leadId, taskId),
    onSuccess: () => qc.invalidateQueries({ queryKey: k.tasks(brandId, leadId) }),
  });
}
