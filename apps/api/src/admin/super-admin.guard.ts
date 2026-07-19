import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { SUPER_ADMIN_KEY } from './super-admin.decorator';

@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<boolean>(SUPER_ADMIN_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required) return true;

    const req = ctx.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!req.user) throw new ForbiddenException('not authenticated');

    const row = await this.prisma.user.findUnique({
      where: { id: req.user.id },
      select: { isSuperAdmin: true, deletedAt: true },
    });
    if (!row || row.deletedAt || !row.isSuperAdmin) {
      throw new ForbiddenException('super admin only');
    }
    return true;
  }
}
