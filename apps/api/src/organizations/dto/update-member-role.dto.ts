import { ApiProperty } from '@nestjs/swagger';
import { IsArray, ArrayMinSize, IsUUID } from 'class-validator';

export class UpdateMemberRolesDto {
  @ApiProperty({ type: [String], description: 'Role IDs to assign (replaces existing)' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  roleIds!: string[];
}
