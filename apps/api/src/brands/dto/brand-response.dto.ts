import { ApiProperty } from '@nestjs/swagger';

export class BrandDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true }) domain!: string | null;
  @ApiProperty({ nullable: true }) industry!: string | null;
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty({ nullable: true }) logoUrl!: string | null;
  @ApiProperty({ nullable: true }) primaryColor!: string | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}

export class BrandColorDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() role!: string;
  @ApiProperty() hex!: string;
  @ApiProperty({ nullable: true }) rgb!: string | null;
  @ApiProperty({ nullable: true }) cmyk!: string | null;
  @ApiProperty({ nullable: true }) pantone!: string | null;
  @ApiProperty() position!: number;
}

export class BrandFontDto {
  @ApiProperty() id!: string;
  @ApiProperty() family!: string;
  @ApiProperty() role!: string;
  @ApiProperty() source!: string;
  @ApiProperty({ nullable: true }) url!: string | null;
  @ApiProperty({ type: [Number] }) weights!: number[];
  @ApiProperty({ nullable: true }) fallback!: string | null;
  @ApiProperty() position!: number;
}

export class BrandGuidelineDto {
  @ApiProperty() id!: string;
  @ApiProperty() section!: string;
  @ApiProperty() title!: string;
  @ApiProperty() content!: string;
  @ApiProperty() position!: number;
  @ApiProperty() version!: number;
  @ApiProperty() updatedAt!: Date;
}

export class BrandAssetDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() name!: string;
  @ApiProperty() url!: string;
  @ApiProperty({ nullable: true }) mimeType!: string | null;
  @ApiProperty({ nullable: true, type: String }) sizeBytes!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class BrandVoiceDto {
  @ApiProperty({ nullable: true }) tone!: string | null;
  @ApiProperty({ nullable: true }) style!: string | null;
  @ApiProperty({ nullable: true }) personality!: string | null;
  @ApiProperty({ type: [String] }) doList!: string[];
  @ApiProperty({ type: [String] }) dontList!: string[];
  @ApiProperty({ type: [Object] }) examples!: unknown[];
  @ApiProperty() updatedAt!: Date;
}
