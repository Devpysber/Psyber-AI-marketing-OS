import { ApiProperty } from '@nestjs/swagger';
import { AiProvider } from '@prisma/client';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class GenerateImageDto {
  @ApiProperty({ enum: AiProvider })
  @IsEnum(AiProvider)
  provider!: AiProvider;

  @ApiProperty({ example: 'gpt-image-1' })
  @IsString()
  @MaxLength(128)
  model!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(4_000)
  prompt!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(4_000)
  negativePrompt?: string;

  @ApiProperty({ required: false, example: '1024x1024' })
  @IsOptional()
  @IsString()
  size?: string;

  @ApiProperty({ required: false, example: '1:1' })
  @IsOptional()
  @IsString()
  aspectRatio?: string;

  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  count?: number;

  @ApiProperty({ required: false, enum: ['standard', 'hd'] })
  @IsOptional()
  @IsIn(['standard', 'hd'])
  quality?: 'standard' | 'hd';

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  seed?: number;
}
