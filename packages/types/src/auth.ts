export type Role = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export interface JwtPayload {
  sub: string;
  tenantId: string;
  role: Role;
  iat?: number;
  exp?: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
