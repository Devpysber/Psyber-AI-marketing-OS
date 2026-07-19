import { ApiProperty } from '@nestjs/swagger';

export class PipelineStageDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() position!: number;
  @ApiProperty() probability!: number;
  @ApiProperty({ nullable: true, type: String }) systemKey!: string | null;
}

export class PipelineDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: [PipelineStageDto] }) stages!: PipelineStageDto[];
}

export class LeadDto {
  @ApiProperty() id!: string;
  @ApiProperty() brandId!: string;
  @ApiProperty({ nullable: true }) email!: string | null;
  @ApiProperty({ nullable: true }) phone!: string | null;
  @ApiProperty({ nullable: true }) firstName!: string | null;
  @ApiProperty({ nullable: true }) lastName!: string | null;
  @ApiProperty({ nullable: true }) company!: string | null;
  @ApiProperty({ nullable: true }) jobTitle!: string | null;
  @ApiProperty({ nullable: true, type: Number }) valueCents!: number | null;
  @ApiProperty() status!: string;
  @ApiProperty() score!: number;
  @ApiProperty({ nullable: true }) source!: string | null;
  @ApiProperty({ nullable: true }) pipelineStageId!: string | null;
  @ApiProperty({ nullable: true }) assignedToId!: string | null;
  @ApiProperty({ nullable: true }) movedToStageAt!: Date | null;
  @ApiProperty({ nullable: true }) closedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class LeadNoteDto {
  @ApiProperty() id!: string;
  @ApiProperty() leadId!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ nullable: true }) createdById!: string | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}

export class LeadTaskDto {
  @ApiProperty() id!: string;
  @ApiProperty() leadId!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true }) dueAt!: Date | null;
  @ApiProperty({ nullable: true }) completedAt!: Date | null;
  @ApiProperty({ nullable: true }) assignedToId!: string | null;
  @ApiProperty() createdAt!: Date;
}
