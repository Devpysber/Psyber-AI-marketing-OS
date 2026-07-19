import { Test } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { SystemRole } from '@prisma/client';
import { TokenService } from './token.service';

describe('TokenService', () => {
  let service: TokenService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_ACCESS_SECRET: 'a'.repeat(32),
              JWT_REFRESH_SECRET: 'b'.repeat(32),
              JWT_ACCESS_EXPIRES_IN: '15m',
              JWT_REFRESH_EXPIRES_IN: '7d',
            }),
          ],
        }),
        JwtModule.register({}),
      ],
      providers: [TokenService],
    }).compile();

    service = moduleRef.get(TokenService);
  });

  it('issues access + refresh tokens with metadata', async () => {
    const tokens = await service.issueTokens({
      userId: 'u1',
      organizationId: 'o1',
      email: 'e@x.com',
      roles: [SystemRole.OWNER],
    });
    expect(tokens.accessToken.split('.')).toHaveLength(3);
    expect(tokens.refreshToken.split('.')).toHaveLength(3);
    expect(tokens.refreshTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(tokens.accessExpiresIn).toBe(900);
    expect(tokens.refreshExpiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('hash is deterministic sha256 hex', () => {
    expect(service.hash('hello')).toBe(
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    );
  });

  it('generateOpaqueToken returns base64url + matching hash', () => {
    const { token, hash } = service.generateOpaqueToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(service.hash(token)).toBe(hash);
  });

  it('access token decodes with correct payload', async () => {
    const jwt = new JwtService({});
    const tokens = await service.issueTokens({
      userId: 'u1',
      organizationId: 'o1',
      email: 'e@x.com',
      roles: [SystemRole.ADMIN],
    });
    const decoded = jwt.decode(tokens.accessToken) as Record<string, unknown>;
    expect(decoded.sub).toBe('u1');
    expect(decoded.type).toBe('access');
    expect(decoded.roles).toEqual(['ADMIN']);
  });
});

// Silence ConfigService unused warning in setup if added later
void ConfigService;
