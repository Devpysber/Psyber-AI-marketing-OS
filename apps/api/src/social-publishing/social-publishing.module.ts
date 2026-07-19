import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import {
  BrandSocialController,
  SocialPublishingController,
} from './social-publishing.controller';
import { SocialPublishingProcessor } from './social-publishing.processor';
import { SocialPublishingService } from './social-publishing.service';
import { SocialWebhookController } from './social-webhook.controller';
import { PublisherRegistry } from './publisher.registry';
import { FacebookPublisher } from './publishers/facebook.publisher';
import { InstagramPublisher } from './publishers/instagram.publisher';
import { LinkedInPublisher } from './publishers/linkedin.publisher';
import { XPublisher } from './publishers/x.publisher';
import {
  SOCIAL_PUBLISHERS,
  SOCIAL_PUBLISH_QUEUE,
} from './social-publishing.constants';

@Module({
  imports: [
    AuthModule,
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        connection: {
          host: cfg.get<string>('REDIS_HOST', 'localhost'),
          port: cfg.get<number>('REDIS_PORT', 6379),
          password: cfg.get<string>('REDIS_PASSWORD') || undefined,
        },
        prefix: cfg.get<string>('BULLMQ_PREFIX', 'psyber:queue'),
      }),
    }),
    BullModule.registerQueue({ name: SOCIAL_PUBLISH_QUEUE }),
  ],
  controllers: [SocialPublishingController, BrandSocialController, SocialWebhookController],
  providers: [
    FacebookPublisher,
    InstagramPublisher,
    LinkedInPublisher,
    XPublisher,
    {
      provide: SOCIAL_PUBLISHERS,
      inject: [FacebookPublisher, InstagramPublisher, LinkedInPublisher, XPublisher],
      useFactory: (
        fb: FacebookPublisher,
        ig: InstagramPublisher,
        li: LinkedInPublisher,
        x: XPublisher,
      ) => [fb, ig, li, x],
    },
    PublisherRegistry,
    SocialPublishingService,
    SocialPublishingProcessor,
  ],
  exports: [SocialPublishingService, PublisherRegistry],
})
export class SocialPublishingModule {}
