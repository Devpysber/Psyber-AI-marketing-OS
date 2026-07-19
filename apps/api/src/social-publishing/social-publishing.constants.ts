import { SocialPlatform } from '@prisma/client';

export const SOCIAL_PUBLISH_QUEUE = 'social-publish';
export const PUBLISH_JOB = 'publish';

export const SOCIAL_PUBLISHERS = Symbol('SOCIAL_PUBLISHERS');

export const SUPPORTED_PLATFORMS: SocialPlatform[] = [
  SocialPlatform.FACEBOOK,
  SocialPlatform.INSTAGRAM,
  SocialPlatform.LINKEDIN,
  SocialPlatform.X,
];

export interface PublishJobData {
  contentPostId: string;
  organizationId: string;
  brandId: string;
}
