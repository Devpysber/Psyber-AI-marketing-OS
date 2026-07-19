import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { SystemRole } from '@prisma/client';

export class InviteMemberDto {
  @ApiProperty({ example: 'newhire@acme.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: SystemRole, required: false, description: 'Use either roleId or systemRole' })
  @IsOptional()
  @IsEnum(SystemRole)
  systemRole?: SystemRole;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}
