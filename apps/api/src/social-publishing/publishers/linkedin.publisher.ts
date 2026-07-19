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
export class LinkedInPublisher implements SocialPublisher {
  readonly platform = SocialPlatform.LINKEDIN;
  private readonly clientId: string | undefined;
  private readonly clientSecret: string | undefined;

  constructor(private readonly config: ConfigService) {
    this.clientId = config.get<string>('LINKEDIN_CLIENT_ID');
    this.clientSecret = config.get<string>('LINKEDIN_CLIENT_SECRET');
  }

  async startOAuth(args: { redirectUri: string }): Promise<OAuthAuthorizeResult> {
    this.assertConfigured();
    const state = generateState();
    const url = buildAuthorizeUrl('https://www.linkedin.com/oauth/v2/authorization', {
      response_type: 'code',
      client_id: this.clientId!,
      redirect_uri: args.redirectUri,
      state,
      scope: 'w_member_social r_liteprofile',
    });
    return { url, state };
  }

  async exchangeCode(args: { code: string; redirectUri: string }): Promise<OAuthTokenResult> {
    this.assertConfigured();
    const token = (await postForm('https://www.linkedin.com/oauth/v2/accessToken', {
      grant_type: 'authorization_code',
      code: args.code,
      redirect_uri: args.redirectUri,
      client_id: this.clientId!,
      client_secret: this.clientSecret!,
    })) as { access_token: string; expires_in?: number; refresh_token?: string };

    const me = await apiJson<{ id: string; localizedFirstName?: string; localizedLastName?: string }>(
      'https://api.linkedin.com/v2/me',
      { method: 'GET', token: token.access_token },
    );

    return {
      accessToken: token.access_token,
      refreshToken: token.refresh_token ?? null,
      expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
      scopes: ['w_member_social'],
      externalId: me.id,
      handle: `${me.localizedFirstName ?? ''} ${me.localizedLastName ?? ''}`.trim() || me.id,
    };
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      const text = [input.caption, input.hashtags.join(' ')].filter(Boolean).join('\n\n');
      const author = `urn:li:person:${input.account.externalId}`;
      const post = await apiJson<{ id: string }>(
        'https://api.linkedin.com/v2/ugcPosts',
        {
          method: 'POST',
          token: input.account.accessToken,
          headers: { 'X-Restli-Protocol-Version': '2.0.0' },
          body: {
            author,
            lifecycleState: 'PUBLISHED',
            specificContent: {
              'com.linkedin.ugc.ShareContent': {
                shareCommentary: { text },
                shareMediaCategory: 'NONE',
              },
            },
            visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
          },
        },
      );
      return {
        externalPostId: post.id,
        externalPostUrl: `https://www.linkedin.com/feed/update/${encodeURIComponent(post.id)}`,
        raw: post,
      };
    } catch (err) {
      throw this.toPublishError(err);
    }
  }

  verifyWebhook(_args: {
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
  }): WebhookVerification {
    // LinkedIn does not push public delivery webhooks for ugc posts; placeholder for partner programs.
    return { valid: false, externalEventId: null, eventType: 'unsupported', externalPostId: null, outcome: 'OTHER' };
  }

  private assertConfigured(): void {
    if (!this.clientId || !this.clientSecret) {
      throw new PublishError('linkedin credentials not configured', false);
    }
  }

  private toPublishError(err: unknown): PublishError {
    const status = (err as { status?: number }).status;
    return new PublishError((err as Error).message, isRetryableStatus(status), status);
  }
}
