import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateFeatureFlagDto {
  @ApiProperty({ example: 'ai.image_video' })
  @IsString()
  @Matches(/^[a-z][a-z0-9._-]*$/, { message: 'lowercase alphanumeric with ._- only' })
  @MaxLength(128)
  key!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(128)
  name!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  description?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  enabledGlobally?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  rolloutPercentage?: number;

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  @IsObject()
  conditions?: Record<string, unknown>;
}

export class UpdateFeatureFlagDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  description?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  enabledGlobally?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  rolloutPercentage?: number;

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  @IsObject()
  conditions?: Record<string, unknown>;
}

export class FlagAssignmentDto {
  @ApiProperty()
  @IsUUID()
  organizationId!: string;

  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}
