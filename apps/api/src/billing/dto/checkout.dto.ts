import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, IsUUID } from 'class-validator';

export class StartCheckoutDto {
  @ApiProperty()
  @IsUUID()
  planId!: string;

  @ApiProperty()
  @IsUrl({ require_tld: false })
  successUrl!: string;

  @ApiProperty()
  @IsUrl({ require_tld: false })
  cancelUrl!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  couponId?: string;
}

export class ChangePlanDto {
  @ApiProperty()
  @IsUUID()
  planId!: string;
}

export class PortalSessionDto {
  @ApiProperty()
  @IsUrl({ require_tld: false })
  returnUrl!: string;
}
