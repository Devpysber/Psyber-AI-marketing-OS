import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SocialPlatform } from '@prisma/client';
import { PublishError } from '../publish-error';
import type {
  OAuthAuthorizeResult,
  OAuthTokenResult,
  PublishInput,
  PublishResult,
  SocialPublisher,
  WebhookVerification,
} from '../types/social-publisher';
import { apiJson, buildAuthorizeUrl, generateState, isRetryableStatus, postForm } from './oauth-utils';

@Injectable()
export class XPublisher implements SocialPublisher {
  readonly platform = SocialPlatform.X;
  private readonly clientId: string | undefined;
  private readonly clientSecret: string | undefined;

  constructor(private readonly config: ConfigService) {
    this.clientId = config.get<string>('X_CLIENT_ID');
    this.clientSecret = config.get<string>('X_CLIENT_SECRET');
  }

  async startOAuth(args: { redirectUri: string }): Promise<OAuthAuthorizeResult> {
    this.assertConfigured();
    const state = generateState();
    const url = buildAuthorizeUrl('https://twitter.com/i/oauth2/authorize', {
      response_type: 'code',
      client_id: this.clientId!,
      redirect_uri: args.redirectUri,
      scope: 'tweet.read tweet.write users.read offline.access',
      state,
      code_challenge: 'challenge',
      code_challenge_method: 'plain',
    });
    return { url, state };
  }

  async exchangeCode(args: { code: string; redirectUri: string }): Promise<OAuthTokenResult> {
    this.assertConfigured();
    const token = (await postForm('https://api.twitter.com/2/oauth2/token', {
      grant_type: 'authorization_code',
      code: args.code,
      redirect_uri: args.redirectUri,
      client_id: this.clientId!,
      code_verifier: 'challenge',
    })) as { access_token: string; refresh_token?: string; expires_in?: number };

    const me = await apiJson<{ data: { id: string; username: string } }>(
      'https://api.twitter.com/2/users/me',
      { method: 'GET', token: token.access_token },
    );

    return {
      accessToken: token.access_token,
      refreshToken: token.refresh_token ?? null,
      expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
      scopes: ['tweet.write'],
      externalId: me.data.id,
      handle: me.data.username,
    };
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      const text = [input.caption, input.hashtags.join(' ')].filter(Boolean).join(' ').slice(0, 280);
      const tweet = await apiJson<{ data: { id: string } }>(
        'https://api.twitter.com/2/tweets',
        { method: 'POST', token: input.account.accessToken, body: { text } },
      );
      return {
        externalPostId: tweet.data.id,
        externalPostUrl: `https://twitter.com/${input.account.handle}/status/${tweet.data.id}`,
        raw: tweet,
      };
    } catch (err) {
      throw this.toPublishError(err);
    }
  }

  verifyWebhook(_args: {
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
  }): WebhookVerification {
    return { valid: false, externalEventId: null, eventType: 'unsupported', externalPostId: null, outcome: 'OTHER' };
  }

  private assertConfigured(): void {
    if (!this.clientId || !this.clientSecret) {
      throw new PublishError('x credentials not configured', false);
    }
  }

  private toPublishError(err: unknown): PublishError {
    const status = (err as { status?: number }).status;
    return new PublishError((err as Error).message, isRetryableStatus(status), status);
  }
}
