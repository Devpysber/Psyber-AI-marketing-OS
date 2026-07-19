import { api } from './client';
import type {
  Lead,
  LeadNote,
  LeadStatus,
  LeadTask,
  LeadTaskStatus,
  Pipeline,
} from './types';

export interface CreateLeadBody {
  email?: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  company?: string;
  jobTitle?: string;
  valueCents?: number;
  status?: LeadStatus;
  pipelineStageId?: string;
  assignedToId?: string;
  source?: string;
  score?: number;
}

export const crmApi = {
  pipeline: (brandId: string) => api.get<Pipeline>(`/brands/${brandId}/pipeline`),

  listLeads: (
    brandId: string,
    params?: { status?: LeadStatus; stageId?: string; q?: string; take?: number },
  ) => api.get<Lead[]>(`/brands/${brandId}/leads`, { query: params }),

  getLead: (brandId: string, id: string) => api.get<Lead>(`/brands/${brandId}/leads/${id}`),

  createLead: (brandId: string, body: CreateLeadBody) =>
    api.post<Lead>(`/brands/${brandId}/leads`, body),

  updateLead: (brandId: string, id: string, body: Partial<CreateLeadBody>) =>
    api.patch<Lead>(`/brands/${brandId}/leads/${id}`, body),

  moveStage: (brandId: string, id: string, body: { pipelineStageId?: string; status?: LeadStatus }) =>
    api.patch<Lead>(`/brands/${brandId}/leads/${id}/stage`, body),

  removeLead: (brandId: string, id: string) =>
    api.delete<void>(`/brands/${brandId}/leads/${id}`),

  listNotes: (brandId: string, leadId: string) =>
    api.get<LeadNote[]>(`/brands/${brandId}/leads/${leadId}/notes`),

  addNote: (brandId: string, leadId: string, body: string) =>
    api.post<LeadNote>(`/brands/${brandId}/leads/${leadId}/notes`, { body }),

  updateNote: (brandId: string, leadId: string, noteId: string, body: string) =>
    api.patch<LeadNote>(`/brands/${brandId}/leads/${leadId}/notes/${noteId}`, { body }),

  removeNote: (brandId: string, leadId: string, noteId: string) =>
    api.delete<void>(`/brands/${brandId}/leads/${leadId}/notes/${noteId}`),

  listTasks: (brandId: string, leadId: string) =>
    api.get<LeadTask[]>(`/brands/${brandId}/leads/${leadId}/tasks`),

  addTask: (
    brandId: string,
    leadId: string,
    body: { title: string; description?: string; dueAt?: string; assignedToId?: string },
  ) => api.post<LeadTask>(`/brands/${brandId}/leads/${leadId}/tasks`, body),

  updateTask: (
    brandId: string,
    leadId: string,
    taskId: string,
    body: { title?: string; description?: string; dueAt?: string; status?: LeadTaskStatus },
  ) => api.patch<LeadTask>(`/brands/${brandId}/leads/${leadId}/tasks/${taskId}`, body),

  removeTask: (brandId: string, leadId: string, taskId: string) =>
    api.delete<void>(`/brands/${brandId}/leads/${leadId}/tasks/${taskId}`),
};
