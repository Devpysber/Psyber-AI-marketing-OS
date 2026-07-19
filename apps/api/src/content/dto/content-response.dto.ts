import { ApiProperty } from '@nestjs/swagger';

export class ContentGenerationDto {
  @ApiProperty() id!: string;
  @ApiProperty() brandId!: string;
  @ApiProperty() channel!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true }) title!: string | null;
  @ApiProperty({ nullable: true }) body!: string | null;
  @ApiProperty({ type: [Object] }) variants!: unknown[];
  @ApiProperty({ type: [String] }) hashtags!: string[];
  @ApiProperty({ nullable: true }) provider!: string | null;
  @ApiProperty({ nullable: true }) model!: string | null;
  @ApiProperty({ nullable: true, type: Number }) tokensInput!: number | null;
  @ApiProperty({ nullable: true, type: Number }) tokensOutput!: number | null;
  @ApiProperty({ nullable: true, type: Number }) durationMs!: number | null;
  @ApiProperty({ nullable: true }) errorMessage!: string | null;
  @ApiProperty() userPrompt!: string;
  @ApiProperty({ nullable: true }) templateId!: string | null;
  @ApiProperty({ nullable: true }) approvedAt!: Date | null;
  @ApiProperty({ nullable: true }) approvedById!: string | null;
  @ApiProperty({ nullable: true }) scheduledAt!: Date | null;
  @ApiProperty({ nullable: true }) publishedAt!: Date | null;
  @ApiProperty({ nullable: true }) socialAccountId!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class ContentTemplateDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() channel!: string;
  @ApiProperty({ nullable: true }) systemPrompt!: string | null;
  @ApiProperty() promptTemplate!: string;
  @ApiProperty({ type: [String] }) variables!: string[];
  @ApiProperty() isDefault!: boolean;
  @ApiProperty({ nullable: true }) brandId!: string | null;
  @ApiProperty() createdAt!: Date;
}
