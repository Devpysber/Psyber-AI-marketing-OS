import { ApiProperty } from '@nestjs/swagger';

export class OrganizationDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ required: false, nullable: true }) billingEmail!: string | null;
  @ApiProperty({ type: Object }) settings!: Record<string, unknown>;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}

export class MemberDto {
  @ApiProperty() userId!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ required: false, nullable: true }) firstName!: string | null;
  @ApiProperty({ required: false, nullable: true }) lastName!: string | null;
  @ApiProperty({ type: [String] }) roleIds!: string[];
  @ApiProperty({ type: [String] }) roleNames!: string[];
  @ApiProperty() createdAt!: Date;
  @ApiProperty() lastLoginAt!: Date | null;
}

export class InvitationDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty() roleId!: string;
  @ApiProperty() roleName!: string;
  @ApiProperty() status!: string;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() invitedById!: string;
}
