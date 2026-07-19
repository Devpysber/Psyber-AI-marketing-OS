import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateBrandGuidelineDto {
  @ApiProperty({ example: 'tone' })
  @IsString()
  @MaxLength(64)
  section!: string;

  @ApiProperty({ example: 'Tone of voice' })
  @IsString()
  @MaxLength(128)
  title!: string;

  @ApiProperty({ description: 'Markdown content' })
  @IsString()
  @MaxLength(50_000)
  content!: string;

  @ApiProperty({ required: false, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}

export class UpdateBrandGuidelineDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  section?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  title?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(50_000)
  content?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}
