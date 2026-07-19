import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { BrandIntelligenceController } from './brand-intelligence.controller';
import { BrandIntelligenceProcessor } from './brand-intelligence.processor';
import { BrandIntelligenceService } from './brand-intelligence.service';
import { BRAND_INTELLIGENCE_QUEUE } from './brand-intelligence.constants';
import { BrandProfileBuilder } from './brand-profile.builder';
import { HttpFetcher } from './crawler/http-fetcher';
import { SiteCrawler } from './crawler/site-crawler';
import { ContactExtractor } from './extractors/contact.extractor';
import { KeywordsExtractor } from './extractors/keywords.extractor';
import { MetadataExtractor } from './extractors/metadata.extractor';
import { ProductsExtractor } from './extractors/products.extractor';
import { ServicesExtractor } from './extractors/services.extractor';
import { ToneExtractor } from './extractors/tone.extractor';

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
    BullModule.registerQueue({ name: BRAND_INTELLIGENCE_QUEUE }),
  ],
  controllers: [BrandIntelligenceController],
  providers: [
    BrandIntelligenceService,
    BrandIntelligenceProcessor,
    BrandProfileBuilder,
    SiteCrawler,
    HttpFetcher,
    MetadataExtractor,
    ServicesExtractor,
    ProductsExtractor,
    ContactExtractor,
    KeywordsExtractor,
    ToneExtractor,
  ],
  exports: [BrandIntelligenceService],
})
export class BrandIntelligenceModule {}
