import { createHmac, timingSafeEqual } from 'node:crypto';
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
export class FacebookPublisher implements SocialPublisher {
  readonly platform = SocialPlatform.FACEBOOK;
  private readonly clientId: string | undefined;
  private readonly clientSecret: string | undefined;
  private readonly apiVersion: string;

  constructor(private readonly config: ConfigService) {
    this.clientId = config.get<string>('FACEBOOK_APP_ID');
    this.clientSecret = config.get<string>('FACEBOOK_APP_SECRET');
    this.apiVersion = config.get<string>('FACEBOOK_API_VERSION', 'v21.0');
  }

  async startOAuth(args: { redirectUri: string }): Promise<OAuthAuthorizeResult> {
    this.assertConfigured();
    const state = generateState();
    const url = buildAuthorizeUrl('https://www.facebook.com/dialog/oauth', {
      client_id: this.clientId!,
      redirect_uri: args.redirectUri,
      state,
      scope: 'pages_manage_posts,pages_read_engagement,pages_show_list',
      response_type: 'code',
    });
    return { url, state };
  }

  async exchangeCode(args: { code: string; redirectUri: string }): Promise<OAuthTokenResult> {
    this.assertConfigured();
    const token = (await postForm(
      `https://graph.facebook.com/${this.apiVersion}/oauth/access_token`,
      {
        client_id: this.clientId!,
        client_secret: this.clientSecret!,
        redirect_uri: args.redirectUri,
        code: args.code,
      },
    )) as { access_token: string; expires_in?: number };

    const me = (await apiJson<{ id: string; name: string }>(
      `https://graph.facebook.com/${this.apiVersion}/me?fields=id,name`,
      { method: 'GET', token: token.access_token },
    ));

    return {
      accessToken: token.access_token,
      refreshToken: null,
      expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
      scopes: ['pages_manage_posts'],
      externalId: me.id,
      handle: me.name,
    };
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      const message = [input.caption, input.hashtags.join(' ')].filter(Boolean).join('\n\n');
      const pageId = input.account.externalId;
      const post = await apiJson<{ id: string }>(
        `https://graph.facebook.com/${this.apiVersion}/${pageId}/feed`,
        {
          method: 'POST',
          token: input.account.accessToken,
          body: { message, ...(input.mediaUrls[0] ? { link: input.mediaUrls[0] } : {}) },
        },
      );
      return {
        externalPostId: post.id,
        externalPostUrl: `https://www.facebook.com/${post.id}`,
        raw: post,
      };
    } catch (err) {
      throw this.toPublishError(err);
    }
  }

  verifyWebhook(args: {
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
  }): WebhookVerification {
    const sig = (args.headers['x-hub-signature-256'] as string | undefined) ?? '';
    let valid = false;
    if (this.clientSecret && sig.startsWith('sha256=')) {
      const expected = createHmac('sha256', this.clientSecret).update(args.rawBody).digest('hex');
      const provided = sig.slice('sha256='.length);
      valid = expected.length === provided.length && timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
    }

    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(args.rawBody) as Record<string, unknown>;
    } catch {
      // ignore
    }
    const entry = Array.isArray(parsed.entry) ? (parsed.entry[0] as Record<string, unknown>) : {};
    const externalEventId = typeof entry.id === 'string' ? entry.id : null;

    return {
      valid,
      externalEventId,
      eventType: 'page_update',
      externalPostId: null,
      outcome: 'OTHER',
    };
  }

  private assertConfigured(): void {
    if (!this.clientId || !this.clientSecret) {
      throw new PublishError('facebook app credentials not configured', false);
    }
  }

  private toPublishError(err: unknown): PublishError {
    const status = (err as { status?: number }).status;
    const msg = (err as Error).message;
    return new PublishError(msg, isRetryableStatus(status), status);
  }
}
