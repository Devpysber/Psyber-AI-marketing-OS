import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class ScheduleContentDto {
  @ApiProperty({ example: '2026-06-20T15:00:00Z' })
  @IsDateString()
  scheduledAt!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  socialAccountId?: string;
}
