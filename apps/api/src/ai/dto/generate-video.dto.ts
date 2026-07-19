import { ApiProperty } from '@nestjs/swagger';
import { AiProvider } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class GenerateVideoDto {
  @ApiProperty({ enum: AiProvider })
  @IsEnum(AiProvider)
  provider!: AiProvider;

  @ApiProperty({ example: 'veo-3.0-generate-001' })
  @IsString()
  @MaxLength(128)
  model!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(4_000)
  prompt!: string;

  @ApiProperty({ required: false, example: 8 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  durationSec?: number;

  @ApiProperty({ required: false, example: '720p' })
  @IsOptional()
  @IsString()
  resolution?: string;

  @ApiProperty({ required: false, example: '16:9' })
  @IsOptional()
  @IsString()
  aspectRatio?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  seed?: number;
}
