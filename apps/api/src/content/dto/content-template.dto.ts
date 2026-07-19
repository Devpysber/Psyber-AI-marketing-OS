import { ApiProperty } from '@nestjs/swagger';
import { ContentChannel } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateContentTemplateDto {
  @ApiProperty({ example: 'Product launch — Instagram' })
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  name!: string;

  @ApiProperty({ enum: ContentChannel })
  @IsEnum(ContentChannel)
  channel!: ContentChannel;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(8_000)
  systemPrompt?: string;

  @ApiProperty({
    description:
      'Template body with {{VAR}} placeholders. Built-in vars: USER_PROMPT, BRAND_NAME, CHANNEL.',
  })
  @IsString()
  @MinLength(10)
  @MaxLength(8_000)
  promptTemplate!: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  variables?: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateContentTemplateDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(8_000)
  systemPrompt?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(8_000)
  promptTemplate?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  variables?: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
