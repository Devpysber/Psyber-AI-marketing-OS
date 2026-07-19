import { Test } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { SystemRole } from '@prisma/client';

const mockReq = { ip: '1.1.1.1', headers: { 'user-agent': 'jest' } } as never;
const mockAuth: Partial<AuthService> = {
  register: jest.fn(),
  login: jest.fn(),
  logout: jest.fn(),
  refresh: jest.fn(),
  forgotPassword: jest.fn(),
  resetPassword: jest.fn(),
  verifyEmail: jest.fn(),
  resendVerification: jest.fn(),
};
const mockTokens: Partial<TokenService> = { hash: jest.fn().mockReturnValue('h') };

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuth },
        { provide: TokenService, useValue: mockTokens },
      ],
    }).compile();
    controller = mod.get(AuthController);
    jest.clearAllMocks();
  });

  it('register forwards to service with request meta', async () => {
    (mockAuth.register as jest.Mock).mockResolvedValue({ ok: 1 });
    const dto = {
      organizationSlug: 'acme',
      organizationName: 'Acme',
      email: 'a@x.com',
      password: 'StrongPass123!',
    };
    await controller.register(dto as never, mockReq);
    expect(mockAuth.register).toHaveBeenCalledWith(dto, { ip: '1.1.1.1', userAgent: 'jest' });
  });

  it('login forwards to service', async () => {
    (mockAuth.login as jest.Mock).mockResolvedValue({ ok: 1 });
    await controller.login({ email: 'a@x.com', password: 'pw' } as never, mockReq);
    expect(mockAuth.login).toHaveBeenCalled();
  });

  it('logout hashes refresh token before passing to service', async () => {
    await controller.logout(
      { id: 'u1', organizationId: 'o1', email: 'e', roles: [SystemRole.OWNER], permissions: [] },
      { refreshToken: 'rt' } as never,
    );
    expect(mockTokens.hash).toHaveBeenCalledWith('rt');
    expect(mockAuth.logout).toHaveBeenCalledWith('u1', 'h');
  });

  it('forgotPassword returns generic message', async () => {
    const res = await controller.forgotPassword({ email: 'a@x.com' } as never, mockReq);
    expect(res.message).toMatch(/If the account exists/);
  });

  it('resendVerification returns generic message', async () => {
    const res = await controller.resendVerification({ email: 'a@x.com' } as never);
    expect(res.message).toMatch(/If the account exists/);
  });
});
