import { ApiProperty } from '@nestjs/swagger';

export class AnalyticsKpiDto {
  @ApiProperty() reach!: number;
  @ApiProperty() impressions!: number;
  @ApiProperty() engagement!: number;
  @ApiProperty() engagementRate!: number;
  @ApiProperty() leads!: number;
  @ApiProperty() conversions!: number;
  @ApiProperty() conversionRate!: number;
  @ApiProperty() revenueCents!: number;
  @ApiProperty() contentPublished!: number;
}

export class TimeseriesPointDto {
  @ApiProperty() bucket!: string;
  @ApiProperty() count!: number;
  @ApiProperty() value!: number;
}

export class TopEventDto {
  @ApiProperty() name!: string;
  @ApiProperty() count!: number;
}

export class ContentPerformanceRowDto {
  @ApiProperty() entityId!: string;
  @ApiProperty({ nullable: true }) title!: string | null;
  @ApiProperty({ nullable: true }) channel!: string | null;
  @ApiProperty() impressions!: number;
  @ApiProperty() clicks!: number;
  @ApiProperty() likes!: number;
  @ApiProperty() comments!: number;
  @ApiProperty() shares!: number;
  @ApiProperty() ctr!: number;
}

export class LeadsFunnelDto {
  @ApiProperty() captured!: number;
  @ApiProperty() qualified!: number;
  @ApiProperty() converted!: number;
  @ApiProperty() captureToQualified!: number;
  @ApiProperty() qualifiedToConverted!: number;
}

export class RevenueDto {
  @ApiProperty() grossCents!: number;
  @ApiProperty() refundsCents!: number;
  @ApiProperty() netCents!: number;
  @ApiProperty() transactions!: number;
  @ApiProperty() averageOrderCents!: number;
}
