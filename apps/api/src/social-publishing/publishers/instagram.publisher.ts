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
export class InstagramPublisher implements SocialPublisher {
  readonly platform = SocialPlatform.INSTAGRAM;
  private readonly clientId: string | undefined;
  private readonly clientSecret: string | undefined;
  private readonly apiVersion: string;

  constructor(private readonly config: ConfigService) {
    this.clientId = config.get<string>('INSTAGRAM_APP_ID') ?? config.get<string>('FACEBOOK_APP_ID');
    this.clientSecret =
      config.get<string>('INSTAGRAM_APP_SECRET') ?? config.get<string>('FACEBOOK_APP_SECRET');
    this.apiVersion = config.get<string>('FACEBOOK_API_VERSION', 'v21.0');
  }

  async startOAuth(args: { redirectUri: string }): Promise<OAuthAuthorizeResult> {
    this.assertConfigured();
    const state = generateState();
    const url = buildAuthorizeUrl('https://www.facebook.com/dialog/oauth', {
      client_id: this.clientId!,
      redirect_uri: args.redirectUri,
      state,
      scope: 'instagram_basic,instagram_content_publish,pages_show_list',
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

    const accounts = await apiJson<{
      data: Array<{ id: string; name: string; instagram_business_account?: { id: string } }>;
    }>(
      `https://graph.facebook.com/${this.apiVersion}/me/accounts?fields=id,name,instagram_business_account`,
      { method: 'GET', token: token.access_token },
    );
    const igAccount = accounts.data.find((a) => a.instagram_business_account);
    if (!igAccount?.instagram_business_account) {
      throw new PublishError('no instagram business account linked to facebook page', false);
    }

    return {
      accessToken: token.access_token,
      refreshToken: null,
      expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
      scopes: ['instagram_content_publish'],
      externalId: igAccount.instagram_business_account.id,
      handle: igAccount.name,
      metadata: { facebookPageId: igAccount.id },
    };
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      const image = input.mediaUrls[0];
      if (!image) {
        throw new PublishError('instagram requires at least one image url', false);
      }
      const igAccountId = input.account.externalId;
      const caption = [input.caption, input.hashtags.join(' ')].filter(Boolean).join('\n\n');

      const container = await apiJson<{ id: string }>(
        `https://graph.facebook.com/${this.apiVersion}/${igAccountId}/media`,
        {
          method: 'POST',
          token: input.account.accessToken,
          body: { image_url: image, caption },
        },
      );
      const publish = await apiJson<{ id: string }>(
        `https://graph.facebook.com/${this.apiVersion}/${igAccountId}/media_publish`,
        {
          method: 'POST',
          token: input.account.accessToken,
          body: { creation_id: container.id },
        },
      );
      return {
        externalPostId: publish.id,
        externalPostUrl: `https://www.instagram.com/p/${publish.id}`,
        raw: { container, publish },
      };
    } catch (err) {
      if (err instanceof PublishError) throw err;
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
    return { valid, externalEventId: null, eventType: 'instagram_update', externalPostId: null, outcome: 'OTHER' };
  }

  private assertConfigured(): void {
    if (!this.clientId || !this.clientSecret) {
      throw new PublishError('instagram app credentials not configured', false);
    }
  }

  private toPublishError(err: unknown): PublishError {
    const status = (err as { status?: number }).status;
    return new PublishError((err as Error).message, isRetryableStatus(status), status);
  }
}
