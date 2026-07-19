import { ApiProperty } from '@nestjs/swagger';
import { FontRole, FontSource } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateBrandFontDto {
  @ApiProperty({ example: 'Inter' })
  @IsString()
  @MaxLength(128)
  family!: string;

  @ApiProperty({ enum: FontRole, default: FontRole.BODY })
  @IsEnum(FontRole)
  role!: FontRole;

  @ApiProperty({ enum: FontSource, default: FontSource.GOOGLE })
  @IsEnum(FontSource)
  source!: FontSource;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUrl()
  url?: string;

  @ApiProperty({ required: false, type: [Number], example: [400, 700] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsInt({ each: true })
  @Min(100, { each: true })
  @Max(1000, { each: true })
  weights?: number[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  fallback?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  licenseInfo?: string;

  @ApiProperty({ required: false, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}

export class UpdateBrandFontDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  family?: string;

  @ApiProperty({ enum: FontRole, required: false })
  @IsOptional()
  @IsEnum(FontRole)
  role?: FontRole;

  @ApiProperty({ enum: FontSource, required: false })
  @IsOptional()
  @IsEnum(FontSource)
  source?: FontSource;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUrl()
  url?: string;

  @ApiProperty({ required: false, type: [Number] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsInt({ each: true })
  weights?: number[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  fallback?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  licenseInfo?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}
