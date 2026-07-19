import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import type { SystemRole } from '@prisma/client';
import type { JwtAccessPayload, JwtRefreshPayload } from './types/authenticated-user';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshTokenJti: string;
  refreshTokenHash: string;
  refreshExpiresAt: Date;
  accessExpiresIn: number;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async issueTokens(args: {
    userId: string;
    organizationId: string;
    email: string;
    roles: SystemRole[];
  }): Promise<IssuedTokens> {
    const accessSecret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    const accessTtl = this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m');
    const refreshTtl = this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');

    const accessPayload: JwtAccessPayload = {
      sub: args.userId,
      organizationId: args.organizationId,
      email: args.email,
      roles: args.roles,
      type: 'access',
    };
    const jti = randomUUID();
    const refreshPayload: JwtRefreshPayload = {
      sub: args.userId,
      organizationId: args.organizationId,
      jti,
      type: 'refresh',
    };

    const accessToken = await this.jwt.signAsync(accessPayload, {
      secret: accessSecret,
      expiresIn: accessTtl,
    });
    const refreshToken = await this.jwt.signAsync(refreshPayload, {
      secret: refreshSecret,
      expiresIn: refreshTtl,
    });

    return {
      accessToken,
      refreshToken,
      refreshTokenJti: jti,
      refreshTokenHash: this.hash(refreshToken),
      refreshExpiresAt: this.calcExpiry(refreshTtl),
      accessExpiresIn: this.ttlSeconds(accessTtl),
    };
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  generateOpaqueToken(bytes = 32): { token: string; hash: string } {
    const token = randomBytes(bytes).toString('base64url');
    return { token, hash: this.hash(token) };
  }

  private calcExpiry(ttl: string): Date {
    const ms = this.ttlSeconds(ttl) * 1000;
    return new Date(Date.now() + ms);
  }

  private ttlSeconds(ttl: string): number {
    const match = /^(\d+)([smhd])$/.exec(ttl);
    if (!match) return Number(ttl) || 0;
    const n = Number(match[1]);
    const unit = match[2] as 's' | 'm' | 'h' | 'd';
    const map: Record<typeof unit, number> = { s: 1, m: 60, h: 3600, d: 86400 };
    return n * map[unit];
  }
}
