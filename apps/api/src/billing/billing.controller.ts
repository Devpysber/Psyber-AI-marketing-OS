import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SystemRole } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { BillingService } from './billing.service';
import {
  ChangePlanDto,
  PortalSessionDto,
  StartCheckoutDto,
} from './dto/checkout.dto';
import { AdjustCreditsDto, RecordUsageDto } from './dto/credits.dto';
import {
  CheckoutResponseDto,
  CreditLedgerEntryDto,
  InvoiceDto,
  PlanDto,
  PortalResponseDto,
  SubscriptionDto,
  UsageRowDto,
} from './dto/response.dto';
import { PlansService } from './plans.service';
import { UsageService } from './usage.service';

@ApiBearerAuth()
@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly plans: PlansService,
    private readonly usage: UsageService,
  ) {}

  @Public()
  @Get('plans')
  @ApiOperation({ summary: 'List public plans' })
  @ApiResponse({ status: 200, type: [PlanDto] })
  listPlans(): Promise<PlanDto[]> {
    return this.plans.listPublic();
  }

  @Get('subscription')
  @ApiOperation({ summary: 'Get current subscription' })
  @ApiResponse({ status: 200, type: SubscriptionDto })
  current(@CurrentUser() actor: AuthenticatedUser): Promise<SubscriptionDto | null> {
    return this.billing.getCurrent(actor);
  }

  @Post('checkout')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Start Stripe checkout for a plan' })
  @ApiResponse({ status: 201, type: CheckoutResponseDto })
  checkout(@Body() dto: StartCheckoutDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.billing.startCheckout(dto, actor);
  }

  @Post('portal')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Create Stripe customer portal session' })
  @ApiResponse({ status: 201, type: PortalResponseDto })
  portal(@Body() dto: PortalSessionDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.billing.portal(dto, actor);
  }

  @Post('subscription/change-plan')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Swap to a new plan (prorated)' })
  changePlan(@Body() dto: ChangePlanDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.billing.changePlan(dto, actor);
  }

  @Post('subscription/cancel')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Cancel at period end' })
  cancel(@CurrentUser() actor: AuthenticatedUser) {
    return this.billing.cancel(actor);
  }

  @Post('subscription/resume')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Resume a sub flagged for cancellation' })
  resume(@CurrentUser() actor: AuthenticatedUser) {
    return this.billing.resume(actor);
  }

  @Get('invoices')
  @ApiOperation({ summary: 'List invoices for organization' })
  @ApiResponse({ status: 200, type: [InvoiceDto] })
  invoices(@CurrentUser() actor: AuthenticatedUser) {
    return this.billing.listInvoices(actor);
  }

  // ---------- USAGE ----------
  @Get('usage')
  @ApiOperation({ summary: 'Current period meters + limits' })
  @ApiResponse({ status: 200, type: [UsageRowDto] })
  listUsage(@CurrentUser() actor: AuthenticatedUser) {
    return this.usage.listUsage(actor.organizationId);
  }

  @Post('usage')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Increment usage meter (enforced against plan limit)' })
  record(@Body() dto: RecordUsageDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.usage.recordUsage(actor.organizationId, dto);
  }

  // ---------- CREDITS ----------
  @Get('credits')
  @ApiOperation({ summary: 'AI credit balance' })
  balance(@CurrentUser() actor: AuthenticatedUser) {
    return this.usage.getBalance(actor.organizationId);
  }

  @Get('credits/ledger')
  @ApiOperation({ summary: 'AI credit ledger entries' })
  @ApiResponse({ status: 200, type: [CreditLedgerEntryDto] })
  ledger(@CurrentUser() actor: AuthenticatedUser) {
    return this.usage.listLedger(actor.organizationId);
  }

  @Post('credits/adjust')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Adjust AI credit balance (topup, refund, manual)' })
  adjust(@Body() dto: AdjustCreditsDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.usage.adjustCredits(actor.organizationId, dto, actor);
  }
}

@ApiTags('billing-webhooks')
@Controller('webhooks/stripe')
export class StripeWebhookController {
  constructor(private readonly billing: BillingService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stripe webhook receiver (signature verified)' })
  async receive(
    @Headers('stripe-signature') signature: string,
    @Req() req: Request,
  ): Promise<{ received: true; type: string }> {
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? '';
    return this.billing.handleWebhook(rawBody, signature);
  }
}
