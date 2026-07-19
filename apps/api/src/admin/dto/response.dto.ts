import { ApiProperty } from '@nestjs/swagger';

export class AdminUserDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ nullable: true }) firstName!: string | null;
  @ApiProperty({ nullable: true }) lastName!: string | null;
  @ApiProperty() organizationId!: string;
  @ApiProperty() organizationName!: string;
  @ApiProperty() status!: string;
  @ApiProperty() isSuperAdmin!: boolean;
  @ApiProperty({ nullable: true }) lastLoginAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class AdminOrganizationDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true }) billingEmail!: string | null;
  @ApiProperty() userCount!: number;
  @ApiProperty() brandCount!: number;
  @ApiProperty({ nullable: true }) subscriptionStatus!: string | null;
  @ApiProperty({ nullable: true }) planTier!: string | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ nullable: true }) deletedAt!: Date | null;
}

export class AdminAiUsageRowDto {
  @ApiProperty() organizationId!: string;
  @ApiProperty() organizationName!: string;
  @ApiProperty() generations!: number;
  @ApiProperty() tokensInput!: number;
  @ApiProperty() tokensOutput!: number;
  @ApiProperty() costCents!: number;
}

export class QueueStatsDto {
  @ApiProperty() name!: string;
  @ApiProperty() waiting!: number;
  @ApiProperty() active!: number;
  @ApiProperty() completed!: number;
  @ApiProperty() failed!: number;
  @ApiProperty() delayed!: number;
  @ApiProperty() paused!: number;
}

export class BillingOverviewDto {
  @ApiProperty() mrrCents!: number;
  @ApiProperty() arrCents!: number;
  @ApiProperty() activeSubscriptions!: number;
  @ApiProperty() trialingSubscriptions!: number;
  @ApiProperty() pastDueSubscriptions!: number;
  @ApiProperty() canceledSubscriptions!: number;
  @ApiProperty({ type: Object }) subsByTier!: Record<string, number>;
  @ApiProperty() last30dRevenueCents!: number;
  @ApiProperty() last30dPayments!: number;
}

export class AuditLogRowDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty({ nullable: true }) userId!: string | null;
  @ApiProperty() action!: string;
  @ApiProperty() resource!: string;
  @ApiProperty({ nullable: true }) resourceId!: string | null;
  @ApiProperty({ nullable: true }) ipAddress!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class FeatureFlagDto {
  @ApiProperty() id!: string;
  @ApiProperty() key!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty() enabledGlobally!: boolean;
  @ApiProperty() rolloutPercentage!: number;
  @ApiProperty({ type: Object }) conditions!: Record<string, unknown>;
  @ApiProperty() assignmentCount!: number;
}

export class FlagAssignmentRowDto {
  @ApiProperty() organizationId!: string;
  @ApiProperty() organizationName!: string;
  @ApiProperty() enabled!: boolean;
  @ApiProperty() createdAt!: Date;
}
