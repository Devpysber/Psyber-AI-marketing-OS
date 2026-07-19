import { Test } from '@nestjs/testing';
import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { SystemRole } from '@prisma/client';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '../mailer/mailer.service';

type Mock<T> = { [K in keyof T]: jest.Mock };

const makePrisma = () => {
  const prisma = {
    $transaction: jest.fn(),
    organization: { findUnique: jest.fn(), create: jest.fn() },
    user: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    role: { create: jest.fn() },
    refreshToken: { create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() },
    emailVerificationToken: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    passwordResetToken: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  };
  return prisma as unknown as PrismaService & typeof prisma;
};

const makeTokens = (): Mock<TokenService> & TokenService =>
  ({
    issueTokens: jest.fn().mockResolvedValue({
      accessToken: 'access.jwt.token',
      refreshToken: 'refresh.jwt.token',
      refreshTokenHash: 'r-hash',
      refreshExpiresAt: new Date(Date.now() + 1000),
      accessExpiresIn: 900,
    }),
    hash: jest.fn().mockReturnValue('hashed'),
    generateOpaqueToken: jest.fn().mockReturnValue({ token: 'op', hash: 'op-hash' }),
  }) as never;

const makeMailer = () =>
  ({
    sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  }) as unknown as MailerService;

describe('AuthService', () => {
  let service: AuthService;
  let prisma: ReturnType<typeof makePrisma>;
  let tokens: ReturnType<typeof makeTokens>;
  let mailer: MailerService;

  beforeEach(async () => {
    prisma = makePrisma();
    tokens = makeTokens();
    mailer = makeMailer();
    const mod = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: TokenService, useValue: tokens },
        { provide: MailerService, useValue: mailer },
      ],
    }).compile();
    service = mod.get(AuthService);
  });

  // ---------- REGISTER ----------
  describe('register', () => {
    it('throws ConflictException when slug taken', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'o1' });
      await expect(
        service.register(
          {
            organizationSlug: 'acme',
            organizationName: 'Acme',
            email: 'a@x.com',
            password: 'StrongPass123!',
          },
          {},
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates org, owner role, user, sends verify email', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        return fn({
          organization: { create: jest.fn().mockResolvedValue({ id: 'o1' }) },
          role: { create: jest.fn().mockResolvedValue({ id: 'r1' }) },
          user: {
            create: jest.fn().mockResolvedValue({ id: 'u1', organizationId: 'o1', email: 'a@x.com' }),
          },
        });
      });
      prisma.emailVerificationToken.create.mockResolvedValue({});
      prisma.refreshToken.create.mockResolvedValue({});

      const res = await service.register(
        {
          organizationSlug: 'acme',
          organizationName: 'Acme',
          email: 'a@x.com',
          password: 'StrongPass123!',
        },
        { ip: '1.1.1.1' },
      );

      expect(res.tokens.accessToken).toBe('access.jwt.token');
      expect(res.user.roles).toEqual([SystemRole.OWNER]);
      expect(mailer.sendVerificationEmail).toHaveBeenCalled();
    });
  });

  // ---------- LOGIN ----------
  describe('login', () => {
    it('throws when user missing', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(service.login({ email: 'x@x.com', password: 'pw12345678' }, {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('throws on bad password', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 'u1',
        organizationId: 'o1',
        email: 'a@x.com',
        passwordHash: await bcrypt.hash('right', 4),
        status: 'ACTIVE',
        emailVerifiedAt: null,
        userRoles: [],
      });
      await expect(
        service.login({ email: 'a@x.com', password: 'wrong-password' }, {}),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('returns tokens + flattened roles on success', async () => {
      const hash = await bcrypt.hash('Secret123!', 4);
      prisma.user.findFirst.mockResolvedValue({
        id: 'u1',
        organizationId: 'o1',
        email: 'a@x.com',
        firstName: 'A',
        lastName: 'B',
        passwordHash: hash,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        userRoles: [{ role: { systemRole: SystemRole.ADMIN } }],
      });
      prisma.user.update.mockResolvedValue({});
      prisma.refreshToken.create.mockResolvedValue({});

      const res = await service.login({ email: 'a@x.com', password: 'Secret123!' }, {});
      expect(res.user.roles).toEqual([SystemRole.ADMIN]);
      expect(res.user.emailVerified).toBe(true);
    });

    it('rejects suspended account', async () => {
      const hash = await bcrypt.hash('Secret123!', 4);
      prisma.user.findFirst.mockResolvedValue({
        id: 'u1',
        organizationId: 'o1',
        email: 'a@x.com',
        passwordHash: hash,
        status: 'SUSPENDED',
        emailVerifiedAt: null,
        userRoles: [],
      });
      await expect(
        service.login({ email: 'a@x.com', password: 'Secret123!' }, {}),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  // ---------- LOGOUT ----------
  describe('logout', () => {
    it('revokes matching refresh token', async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
      await service.logout('u1', 'r-hash');
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1', tokenHash: 'r-hash', revokedAt: null },
        data: expect.objectContaining({ revokedAt: expect.any(Date) }),
      });
    });
  });

  // ---------- REFRESH ----------
  describe('refresh', () => {
    it('rejects unknown token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(null);
      await expect(
        service.refresh(
          { sub: 'u1', organizationId: 'o1', jti: 'j1', type: 'refresh' },
          'raw',
          {},
        ),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects expired token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 'rt1',
        userId: 'u1',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 1000),
      });
      await expect(
        service.refresh(
          { sub: 'u1', organizationId: 'o1', jti: 'j1', type: 'refresh' },
          'raw',
          {},
        ),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rotates token and issues new pair', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 'rt1',
        userId: 'u1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 10_000),
      });
      prisma.refreshToken.update.mockResolvedValue({});
      prisma.refreshToken.create.mockResolvedValue({});
      prisma.user.findFirst.mockResolvedValue({
        id: 'u1',
        organizationId: 'o1',
        email: 'a@x.com',
        firstName: null,
        lastName: null,
        emailVerifiedAt: null,
        userRoles: [{ role: { systemRole: SystemRole.EDITOR } }],
      });
      const res = await service.refresh(
        { sub: 'u1', organizationId: 'o1', jti: 'j1', type: 'refresh' },
        'raw',
        {},
      );
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'rt1' },
        data: expect.objectContaining({ revokedAt: expect.any(Date) }),
      });
      expect(res.user.roles).toEqual([SystemRole.EDITOR]);
    });
  });

  // ---------- FORGOT / RESET ----------
  describe('forgotPassword', () => {
    it('no-op on missing user (no leak)', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await service.forgotPassword({ email: 'x@x.com' });
      expect(mailer.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('creates reset token + sends email when user exists', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1', email: 'a@x.com' });
      prisma.passwordResetToken.create.mockResolvedValue({});
      await service.forgotPassword({ email: 'a@x.com' }, '2.2.2.2');
      expect(prisma.passwordResetToken.create).toHaveBeenCalled();
      expect(mailer.sendPasswordResetEmail).toHaveBeenCalledWith('a@x.com', 'op');
    });
  });

  describe('resetPassword', () => {
    it('rejects expired / used tokens', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'p1',
        userId: 'u1',
        usedAt: new Date(),
        expiresAt: new Date(Date.now() + 10000),
      });
      await expect(
        service.resetPassword({ token: 'x'.repeat(40), password: 'NewPass1234!' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('updates password, marks token used, revokes refresh tokens', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'p1',
        userId: 'u1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 10000),
      });
      prisma.$transaction.mockResolvedValue([]);
      await service.resetPassword({ token: 'x'.repeat(40), password: 'NewPass1234!' });
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  // ---------- VERIFY EMAIL ----------
  describe('verifyEmail', () => {
    it('rejects bad token', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue(null);
      await expect(service.verifyEmail({ token: 'x'.repeat(40) })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('marks user verified', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue({
        id: 'e1',
        userId: 'u1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 10000),
      });
      prisma.$transaction.mockResolvedValue([]);
      await service.verifyEmail({ token: 'x'.repeat(40) });
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});
