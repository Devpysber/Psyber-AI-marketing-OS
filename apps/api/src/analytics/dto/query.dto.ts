import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class RangeQueryDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  brandId?: string;

  @ApiProperty({ required: false, example: '2026-05-01T00:00:00Z' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiProperty({ required: false, example: '2026-06-01T00:00:00Z' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class TimeseriesQueryDto extends RangeQueryDto {
  @ApiProperty({ example: 'reach.pageview' })
  @IsString()
  @MaxLength(128)
  metric!: string;

  @ApiProperty({ required: false, enum: ['day', 'hour', 'week'], default: 'day' })
  @IsOptional()
  @IsIn(['day', 'hour', 'week'])
  bucket?: 'day' | 'hour' | 'week';
}
