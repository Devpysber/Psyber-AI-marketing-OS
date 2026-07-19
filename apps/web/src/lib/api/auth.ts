import { api } from './client';
import type { AuthResponse } from './types';

export const authApi = {
  login: (body: { email: string; password: string }) =>
    api.post<AuthResponse>('/auth/login', body, { auth: false }),
  register: (body: {
    organizationSlug: string;
    organizationName: string;
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
  }) => api.post<AuthResponse>('/auth/register', body, { auth: false }),
  logout: (refreshToken: string) => api.post<void>('/auth/logout', { refreshToken }),
  forgotPassword: (email: string) =>
    api.post<{ message: string }>('/auth/forgot-password', { email }, { auth: false }),
  resetPassword: (token: string, password: string) =>
    api.post<void>('/auth/reset-password', { token, password }, { auth: false }),
  verifyEmail: (token: string) =>
    api.post<void>('/auth/verify-email', { token }, { auth: false }),
};
