import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SystemRole } from '@prisma/client';
import { RolesGuard } from './roles.guard';

const ctxWithUser = (user: { roles: SystemRole[] }): ExecutionContext =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => undefined,
    getClass: () => undefined,
  }) as unknown as ExecutionContext;

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('allows when no roles required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined as never);
    expect(guard.canActivate(ctxWithUser({ roles: [SystemRole.VIEWER] }))).toBe(true);
  });

  it('OWNER passes ADMIN requirement (hierarchy)', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([SystemRole.ADMIN]);
    expect(guard.canActivate(ctxWithUser({ roles: [SystemRole.OWNER] }))).toBe(true);
  });

  it('VIEWER cannot meet EDITOR requirement', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([SystemRole.EDITOR]);
    expect(() => guard.canActivate(ctxWithUser({ roles: [SystemRole.VIEWER] }))).toThrow(
      ForbiddenException,
    );
  });

  it('MANAGER meets MANAGER requirement', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([SystemRole.MANAGER]);
    expect(guard.canActivate(ctxWithUser({ roles: [SystemRole.MANAGER] }))).toBe(true);
  });
});
