import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { SystemRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '../mailer/mailer.service';
import { TokenService } from './token.service';
import type { RegisterDto } from './dto/register.dto';
import type { LoginDto } from './dto/login.dto';
import type { ForgotPasswordDto } from './dto/forgot-password.dto';
import type { ResetPasswordDto } from './dto/reset-password.dto';
import type { VerifyEmailDto } from './dto/verify-email.dto';
import type { AuthResponseDto } from './dto/auth-response.dto';
import type { JwtRefreshPayload } from './types/authenticated-user';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly mailer: MailerService,
  ) {}

  // ---------- REGISTER ----------
  async register(dto: RegisterDto, meta: { ip?: string; userAgent?: string }): Promise<AuthResponseDto> {
    const existingOrg = await this.prisma.organization.findUnique({ where: { slug: dto.organizationSlug } });
    if (existingOrg) throw new ConflictException('organization slug taken');

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const { user, ownerRole } = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          slug: dto.organizationSlug,
          name: dto.organizationName,
          billingEmail: dto.email,
        },
      });

      const ownerRole = await tx.role.create({
        data: {
          organizationId: org.id,
          name: 'Owner',
          systemRole: SystemRole.OWNER,
          isSystem: true,
        },
      });

      const user = await tx.user.create({
        data: {
          organizationId: org.id,
          email: dto.email.toLowerCase(),
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          userRoles: { create: { roleId: ownerRole.id } },
        },
      });

      return { user, ownerRole };
    });

    const verifyToken = await this.createEmailVerificationToken(user.id);
    await this.mailer.sendVerificationEmail(user.email, verifyToken);

    return this.buildAuthResponse(
      { id: user.id, organizationId: user.organizationId, email: user.email, emailVerified: false },
      [SystemRole.OWNER],
      meta,
    );
  }

  // ---------- LOGIN ----------
  async login(dto: LoginDto, meta: { ip?: string; userAgent?: string }): Promise<AuthResponseDto> {
    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      include: { userRoles: { include: { role: true } } },
    });
    if (!user) throw new UnauthorizedException('invalid credentials');

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('invalid credentials');

    if (user.status !== 'ACTIVE') throw new UnauthorizedException('account not active');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    const roles = user.userRoles
      .map((ur) => ur.role.systemRole)
      .filter((r): r is SystemRole => r !== null);

    return this.buildAuthResponse(
      {
        id: user.id,
        organizationId: user.organizationId,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        emailVerified: user.emailVerifiedAt !== null,
        isSuperAdmin: user.isSuperAdmin,
      },
      roles,
      meta,
    );
  }

  // ---------- LOGOUT ----------
  async logout(userId: string, refreshTokenHash: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, tokenHash: refreshTokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ---------- REFRESH ----------
  async refresh(
    payload: JwtRefreshPayload,
    rawToken: string,
    meta: { ip?: string; userAgent?: string },
  ): Promise<AuthResponseDto> {
    const tokenHash = this.tokens.hash(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('invalid refresh token');
    }
    if (stored.userId !== payload.sub) throw new UnauthorizedException('token user mismatch');

    // Rotation: revoke current.
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      include: { userRoles: { include: { role: true } } },
    });
    if (!user) throw new UnauthorizedException('user not found');

    const roles = user.userRoles
      .map((ur) => ur.role.systemRole)
      .filter((r): r is SystemRole => r !== null);

    return this.buildAuthResponse(
      {
        id: user.id,
        organizationId: user.organizationId,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        emailVerified: user.emailVerifiedAt !== null,
        isSuperAdmin: user.isSuperAdmin,
      },
      roles,
      meta,
    );
  }

  // ---------- FORGOT PASSWORD ----------
  async forgotPassword(dto: ForgotPasswordDto, ip?: string): Promise<void> {
    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null } });
    // No-op silent on missing user; do not leak account existence.
    if (!user) return;

    const { token, hash } = this.tokens.generateOpaqueToken();
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        ipAddress: ip,
      },
    });
    await this.mailer.sendPasswordResetEmail(user.email, token);
  }

  // ---------- RESET PASSWORD ----------
  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const hash = this.tokens.hash(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: hash } });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('invalid or expired token');
    }
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  // ---------- EMAIL VERIFICATION ----------
  async verifyEmail(dto: VerifyEmailDto): Promise<void> {
    const hash = this.tokens.hash(dto.token);
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hash },
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('invalid or expired token');
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      }),
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);
  }

  async resendVerification(email: string): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { email: email.toLowerCase(), deletedAt: null },
    });
    if (!user || user.emailVerifiedAt) return;
    const token = await this.createEmailVerificationToken(user.id);
    await this.mailer.sendVerificationEmail(user.email, token);
  }

  // ---------- helpers ----------
  private async createEmailVerificationToken(userId: string): Promise<string> {
    const { token, hash } = this.tokens.generateOpaqueToken();
    await this.prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    return token;
  }

  private async buildAuthResponse(
    user: {
      id: string;
      organizationId: string;
      email: string;
      firstName?: string | null;
      lastName?: string | null;
      emailVerified: boolean;
      isSuperAdmin?: boolean;
    },
    roles: SystemRole[],
    meta: { ip?: string; userAgent?: string },
  ): Promise<AuthResponseDto> {
    const issued = await this.tokens.issueTokens({
      userId: user.id,
      organizationId: user.organizationId,
      email: user.email,
      roles,
    });
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: issued.refreshTokenHash,
        expiresAt: issued.refreshExpiresAt,
        userAgent: meta.userAgent,
        ipAddress: meta.ip,
      },
    });
    return {
      user: {
        id: user.id,
        organizationId: user.organizationId,
        email: user.email,
        firstName: user.firstName ?? null,
        lastName: user.lastName ?? null,
        roles: roles.map(String),
        emailVerified: user.emailVerified,
        isSuperAdmin: user.isSuperAdmin ?? false,
      },
      tokens: {
        accessToken: issued.accessToken,
        refreshToken: issued.refreshToken,
        expiresIn: issued.accessExpiresIn,
        tokenType: 'Bearer',
      },
    };
  }
}
