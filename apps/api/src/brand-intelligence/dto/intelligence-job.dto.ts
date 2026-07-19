import { ApiProperty } from '@nestjs/swagger';

export class IntelligenceJobDto {
  @ApiProperty() id!: string;
  @ApiProperty() brandId!: string;
  @ApiProperty() url!: string;
  @ApiProperty() status!: string;
  @ApiProperty() attempts!: number;
  @ApiProperty({ nullable: true }) startedAt!: Date | null;
  @ApiProperty({ nullable: true }) completedAt!: Date | null;
  @ApiProperty({ nullable: true }) error!: string | null;
  @ApiProperty({ type: Object, nullable: true }) result!: unknown;
  @ApiProperty() createdAt!: Date;
}
