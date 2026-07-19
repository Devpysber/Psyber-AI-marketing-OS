import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, MinLength, IsUrl } from 'class-validator';

export class CreateBrandDto {
  @ApiProperty({ example: 'acme-main' })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[a-z0-9-]+$/, { message: 'slug must be lowercase alphanumeric or hyphen' })
  slug!: string;

  @ApiProperty({ example: 'Acme Main Brand' })
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  name!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUrl()
  domain?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  industry?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ required: false, example: '#0055FF' })
  @IsOptional()
  @IsString()
  @Matches(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, { message: 'primaryColor must be hex' })
  primaryColor?: string;
}
