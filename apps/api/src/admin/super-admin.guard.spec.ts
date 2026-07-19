import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SuperAdminGuard } from './super-admin.guard';
import { PrismaService } from '../prisma/prisma.service';

const ctx = (user?: { id: string }): ExecutionContext =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => undefined,
    getClass: () => undefined,
  }) as unknown as ExecutionContext;

describe('SuperAdminGuard', () => {
  const prisma = { user: { findUnique: jest.fn() } } as unknown as PrismaService;
  let guard: SuperAdminGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new SuperAdminGuard(reflector, prisma);
    jest.clearAllMocks();
  });

  it('passes when SuperAdminOnly not set', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined as never);
    expect(await guard.canActivate(ctx({ id: 'u1' }))).toBe(true);
  });

  it('rejects when no user', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    await expect(guard.canActivate(ctx())).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects when user is not super admin', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      isSuperAdmin: false,
      deletedAt: null,
    });
    await expect(guard.canActivate(ctx({ id: 'u1' }))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows super admin', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      isSuperAdmin: true,
      deletedAt: null,
    });
    expect(await guard.canActivate(ctx({ id: 'u1' }))).toBe(true);
  });
});
