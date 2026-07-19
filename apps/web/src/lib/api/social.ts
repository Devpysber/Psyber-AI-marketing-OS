import { api } from './client';
import type { SocialAccount } from './types';

export const socialApi = {
  list: (brandId: string) => api.get<SocialAccount[]>(`/brands/${brandId}/social-accounts`),
  disconnect: (brandId: string, id: string) =>
    api.delete<void>(`/brands/${brandId}/social-accounts/${id}`),
};
