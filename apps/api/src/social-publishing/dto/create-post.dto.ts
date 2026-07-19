import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateSocialPostDto {
  @ApiProperty()
  @IsUUID()
  socialAccountId!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  contentGenerationId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  caption?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  hashtags?: string[];

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl({ require_tld: false }, { each: true })
  mediaUrls?: string[];

  @ApiProperty({ required: false, description: 'ISO timestamp; if omitted, publishes immediately' })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
