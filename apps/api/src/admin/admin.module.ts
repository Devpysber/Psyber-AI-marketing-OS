import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BRAND_INTELLIGENCE_QUEUE } from '../brand-intelligence/brand-intelligence.constants';
import { SOCIAL_PUBLISH_QUEUE } from '../social-publishing/social-publishing.constants';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { FeatureFlagsService } from './feature-flags.service';
import { QueueMonitorService } from './queue-monitor.service';
import { SuperAdminGuard } from './super-admin.guard';

@Module({
  imports: [
    AuthModule,
    BullModule.registerQueue(
      { name: BRAND_INTELLIGENCE_QUEUE },
      { name: SOCIAL_PUBLISH_QUEUE },
    ),
  ],
  controllers: [AdminController],
  providers: [AdminService, FeatureFlagsService, QueueMonitorService, SuperAdminGuard],
  exports: [FeatureFlagsService],
})
export class AdminModule {}
