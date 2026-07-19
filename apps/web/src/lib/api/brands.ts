import { api } from './client';
import type { Brand } from './types';

export const brandsApi = {
  list: () => api.get<Brand[]>('/brands'),
  get: (id: string) => api.get<Brand>(`/brands/${id}`),
  create: (body: { slug: string; name: string; domain?: string; industry?: string; description?: string; primaryColor?: string }) =>
    api.post<Brand>('/brands', body),
  update: (id: string, body: Partial<Brand>) => api.patch<Brand>(`/brands/${id}`, body),
  remove: (id: string) => api.delete<void>(`/brands/${id}`),
};
