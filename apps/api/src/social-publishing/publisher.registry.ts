import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { SOCIAL_PUBLISHERS } from './social-publishing.constants';
import type { SocialPublisher } from './types/social-publisher';

@Injectable()
export class PublisherRegistry {
  private readonly byPlatform: Map<SocialPlatform, SocialPublisher>;

  constructor(@Inject(SOCIAL_PUBLISHERS) publishers: SocialPublisher[]) {
    this.byPlatform = new Map(publishers.map((p) => [p.platform, p]));
  }

  get(platform: SocialPlatform): SocialPublisher {
    const p = this.byPlatform.get(platform);
    if (!p) throw new BadRequestException(`platform not supported: ${platform}`);
    return p;
  }

  list(): SocialPlatform[] {
    return [...this.byPlatform.keys()];
  }
}
