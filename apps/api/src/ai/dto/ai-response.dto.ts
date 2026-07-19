import { ApiProperty } from '@nestjs/swagger';

export class AiGenerationDto {
  @ApiProperty() id!: string;
  @ApiProperty() provider!: string;
  @ApiProperty() model!: string;
  @ApiProperty() kind!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: Object, nullable: true }) result!: unknown;
  @ApiProperty({ nullable: true, type: Number }) tokensInput!: number | null;
  @ApiProperty({ nullable: true, type: Number }) tokensOutput!: number | null;
  @ApiProperty({ nullable: true, type: Number }) costCents!: number | null;
  @ApiProperty({ nullable: true, type: Number }) durationMs!: number | null;
  @ApiProperty({ nullable: true, type: String }) errorMessage!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class AvailableProviderDto {
  @ApiProperty() key!: string;
  @ApiProperty({ type: [String] }) kinds!: string[];
}
