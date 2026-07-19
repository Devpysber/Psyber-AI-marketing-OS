import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { MailerModule } from './mailer/mailer.module';
import { AuthModule } from './auth/auth.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { StorageModule } from './storage/storage.module';
import { BrandsModule } from './brands/brands.module';
import { BrandIntelligenceModule } from './brand-intelligence/brand-intelligence.module';
import { AIModule } from './ai/ai.module';
import { ContentModule } from './content/content.module';
import { SocialPublishingModule } from './social-publishing/social-publishing.module';
import { CrmModule } from './crm/crm.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { BillingModule } from './billing/billing.module';
import { AdminModule } from './admin/admin.module';
import { ObservabilityModule } from './observability/observability.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env.local', '.env'],
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    PrismaModule,
    MailerModule,
    AuthModule,
    StorageModule,
    OrganizationsModule,
    BrandsModule,
    BrandIntelligenceModule,
    AIModule,
    ContentModule,
    SocialPublishingModule,
    CrmModule,
    AnalyticsModule,
    BillingModule,
    AdminModule,
    ObservabilityModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
