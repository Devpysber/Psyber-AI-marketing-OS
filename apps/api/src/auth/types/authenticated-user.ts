import type { SystemRole } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  organizationId: string;
  email: string;
  roles: SystemRole[];
  permissions: string[];
}

export interface JwtAccessPayload {
  sub: string;
  organizationId: string;
  email: string;
  roles: SystemRole[];
  type: 'access';
}

export interface JwtRefreshPayload {
  sub: string;
  organizationId: string;
  jti: string;
  type: 'refresh';
}
