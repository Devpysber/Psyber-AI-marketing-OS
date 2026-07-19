import { ApiProperty } from '@nestjs/swagger';
import { AiProvider, ContentChannel } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class GenerateContentDto {
  @ApiProperty({ enum: ContentChannel })
  @IsEnum(ContentChannel)
  channel!: ContentChannel;

  @ApiProperty({ enum: AiProvider, default: AiProvider.ANTHROPIC })
  @IsEnum(AiProvider)
  provider!: AiProvider;

  @ApiProperty({ example: 'claude-sonnet-4-6' })
  @IsString()
  @MaxLength(128)
  model!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(8_000)
  userPrompt!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  @IsObject()
  variables?: Record<string, string>;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(32_000)
  maxTokens?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;
}
