import { api } from './client';
import type { Member } from './types';

export const organizationsApi = {
  get: (id: string) => api.get<{ id: string; name: string; slug: string }>(`/organizations/${id}`),
  members: (id: string) => api.get<Member[]>(`/organizations/${id}/members`),
  invite: (id: string, body: { email: string; systemRole?: string; roleId?: string }) =>
    api.post<{ id: string }>(`/organizations/${id}/invitations`, body),
};
