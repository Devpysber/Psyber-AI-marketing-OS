import { ApiProperty } from '@nestjs/swagger';

export class PlanDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() tier!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty() priceCents!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() interval!: string;
  @ApiProperty() aiCreditsIncluded!: number;
  @ApiProperty({ type: Object }) meterLimits!: Record<string, number>;
  @ApiProperty({ type: Object }) features!: Record<string, unknown>;
  @ApiProperty() position!: number;
}

export class SubscriptionDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() planId!: string;
  @ApiProperty() planTier!: string;
  @ApiProperty() planName!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true }) trialEndsAt!: Date | null;
  @ApiProperty({ nullable: true }) currentPeriodStart!: Date | null;
  @ApiProperty({ nullable: true }) currentPeriodEnd!: Date | null;
  @ApiProperty() cancelAtPeriodEnd!: boolean;
  @ApiProperty({ nullable: true }) canceledAt!: Date | null;
  @ApiProperty() aiCreditsBalance!: number;
  @ApiProperty() createdAt!: Date;
}

export class CheckoutResponseDto {
  @ApiProperty() url!: string;
  @ApiProperty() sessionId!: string;
}

export class PortalResponseDto {
  @ApiProperty() url!: string;
}

export class InvoiceDto {
  @ApiProperty() id!: string;
  @ApiProperty() stripeInvoiceId!: string;
  @ApiProperty({ nullable: true }) number!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty() amountDueCents!: number;
  @ApiProperty() amountPaidCents!: number;
  @ApiProperty() amountRemainingCents!: number;
  @ApiProperty() currency!: string;
  @ApiProperty({ nullable: true }) hostedInvoiceUrl!: string | null;
  @ApiProperty({ nullable: true }) pdfUrl!: string | null;
  @ApiProperty({ nullable: true }) issuedAt!: Date | null;
  @ApiProperty({ nullable: true }) paidAt!: Date | null;
}

export class UsageRowDto {
  @ApiProperty() metric!: string;
  @ApiProperty() periodStart!: Date;
  @ApiProperty() periodEnd!: Date;
  @ApiProperty() count!: number;
  @ApiProperty({ nullable: true, type: Number }) limit!: number | null;
}

export class CreditLedgerEntryDto {
  @ApiProperty() id!: string;
  @ApiProperty() reason!: string;
  @ApiProperty() delta!: number;
  @ApiProperty() balanceAfter!: number;
  @ApiProperty({ nullable: true }) referenceType!: string | null;
  @ApiProperty({ nullable: true }) referenceId!: string | null;
  @ApiProperty() createdAt!: Date;
}
