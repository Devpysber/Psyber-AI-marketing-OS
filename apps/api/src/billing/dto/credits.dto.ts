import { ApiProperty } from '@nestjs/swagger';
import { AiCreditReason } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AdjustCreditsDto {
  @ApiProperty({ description: 'Positive to add, negative to debit', example: 500 })
  @IsInt()
  @Min(-100_000)
  @Max(100_000)
  delta!: number;

  @ApiProperty({ enum: AiCreditReason })
  @IsEnum(AiCreditReason)
  reason!: AiCreditReason;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  referenceType?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  note?: string;
}

export class RecordUsageDto {
  @ApiProperty({ example: 'content.generated' })
  @IsString()
  @MaxLength(128)
  metric!: string;

  @ApiProperty({ default: 1 })
  @IsInt()
  @Min(1)
  @Max(100_000)
  amount!: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  referenceType?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  referenceId?: string;
}
