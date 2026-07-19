'use client';

import { useMutation } from '@tanstack/react-query';
import { authApi } from '@/lib/api/auth';
import { setTokens } from '@/lib/auth/session';
import type { AuthResponse } from '@/lib/api/types';

function setSuperAdminCookie(value: boolean): void {
  if (typeof document === 'undefined') return;
  document.cookie = `psy_super=${value ? '1' : '0'}; Path=/; SameSite=Lax; Max-Age=2592000`;
}

export function useLogin() {
  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (res: AuthResponse) => {
      setTokens({
        accessToken: res.tokens.accessToken,
        refreshToken: res.tokens.refreshToken,
      });
      setSuperAdminCookie(res.user.isSuperAdmin);
    },
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: authApi.register,
    onSuccess: (res: AuthResponse) => {
      setTokens({
        accessToken: res.tokens.accessToken,
        refreshToken: res.tokens.refreshToken,
      });
      setSuperAdminCookie(res.user.isSuperAdmin);
    },
  });
}
