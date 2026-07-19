import { ApiProperty } from '@nestjs/swagger';
import { ColorRole } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateBrandColorDto {
  @ApiProperty({ example: 'Primary Blue' })
  @IsString()
  @MaxLength(64)
  name!: string;

  @ApiProperty({ enum: ColorRole, default: ColorRole.CUSTOM })
  @IsEnum(ColorRole)
  role!: ColorRole;

  @ApiProperty({ example: '#0055FF' })
  @IsString()
  @Matches(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, { message: 'hex must be valid' })
  hex!: string;

  @ApiProperty({ required: false, example: 'rgb(0,85,255)' })
  @IsOptional()
  @IsString()
  rgb?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  cmyk?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  pantone?: string;

  @ApiProperty({ required: false, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}

export class UpdateBrandColorDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;

  @ApiProperty({ enum: ColorRole, required: false })
  @IsOptional()
  @IsEnum(ColorRole)
  role?: ColorRole;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Matches(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)
  hex?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  rgb?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  cmyk?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  pantone?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}
