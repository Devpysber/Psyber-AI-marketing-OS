import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';

const ctxWithUser = (permissions: string[]): ExecutionContext =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user: { permissions } }) }),
    getHandler: () => undefined,
    getClass: () => undefined,
  }) as unknown as ExecutionContext;

describe('PermissionsGuard', () => {
  let reflector: Reflector;
  let guard: PermissionsGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new PermissionsGuard(reflector);
  });

  it('allows when no permissions required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined as never);
    expect(guard.canActivate(ctxWithUser([]))).toBe(true);
  });

  it('grants when user has all required permissions', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['brand.read', 'brand.write']);
    expect(guard.canActivate(ctxWithUser(['brand.read', 'brand.write', 'brand.delete']))).toBe(true);
  });

  it('denies when missing one required permission', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['brand.read', 'brand.write']);
    expect(() => guard.canActivate(ctxWithUser(['brand.read']))).toThrow(ForbiddenException);
  });
});
