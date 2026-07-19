import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { SystemRole } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { AuthenticatedUser } from '../types/authenticated-user';

const ROLE_RANK: Record<SystemRole, number> = {
  OWNER: 50,
  ADMIN: 40,
  MANAGER: 30,
  EDITOR: 20,
  VIEWER: 10,
};

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<SystemRole[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const { user } = ctx.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    if (!user) throw new ForbiddenException('no user on request');

    const userMax = user.roles.reduce((m, r) => Math.max(m, ROLE_RANK[r] ?? 0), 0);
    const requiredMin = required.reduce((m, r) => Math.min(m, ROLE_RANK[r] ?? 99), 99);

    if (userMax < requiredMin) {
      throw new ForbiddenException(`requires one of: ${required.join(', ')}`);
    }
    return true;
  }
}
