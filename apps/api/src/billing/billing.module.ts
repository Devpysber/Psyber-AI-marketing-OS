import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingController, StripeWebhookController } from './billing.controller';
import { BillingService } from './billing.service';
import { PlansService } from './plans.service';
import { StripeService } from './stripe.service';
import { UsageService } from './usage.service';

@Module({
  imports: [AuthModule],
  controllers: [BillingController, StripeWebhookController],
  providers: [BillingService, PlansService, StripeService, UsageService],
  exports: [BillingService, UsageService, PlansService],
})
export class BillingModule {}
