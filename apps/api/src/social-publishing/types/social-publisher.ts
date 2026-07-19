import type { SocialPlatform } from '@prisma/client';

export interface OAuthAuthorizeResult {
  url: string;
  state: string;
}

export interface OAuthTokenResult {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scopes: string[];
  externalId: string;
  handle: string;
  metadata?: Record<string, unknown>;
}

export interface PublishInput {
  account: {
    id: string;
    externalId: string;
    handle: string;
    accessToken: string;
    refreshToken: string | null;
    metadata: Record<string, unknown>;
  };
  caption: string;
  hashtags: string[];
  mediaUrls: string[];
}

export interface PublishResult {
  externalPostId: string;
  externalPostUrl: string | null;
  raw?: unknown;
}

export interface WebhookVerification {
  valid: boolean;
  externalEventId: string | null;
  eventType: string;
  externalPostId: string | null;
  outcome: 'PUBLISHED' | 'FAILED' | 'OTHER';
}

export interface SocialPublisher {
  readonly platform: SocialPlatform;

  startOAuth(args: {
    organizationId: string;
    brandId: string;
    userId: string;
    redirectUri: string;
  }): Promise<OAuthAuthorizeResult>;

  exchangeCode(args: { code: string; redirectUri: string }): Promise<OAuthTokenResult>;

  publish(input: PublishInput): Promise<PublishResult>;

  verifyWebhook(args: {
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
    query: Record<string, string | string[] | undefined>;
  }): WebhookVerification;
}
