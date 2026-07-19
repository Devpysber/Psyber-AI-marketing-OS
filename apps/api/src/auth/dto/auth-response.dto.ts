import { ApiProperty } from '@nestjs/swagger';

export class AuthUserDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ required: false }) firstName?: string | null;
  @ApiProperty({ required: false }) lastName?: string | null;
  @ApiProperty({ type: [String] }) roles!: string[];
  @ApiProperty({ type: Boolean }) emailVerified!: boolean;
  @ApiProperty({ type: Boolean }) isSuperAdmin!: boolean;
}

export class AuthTokensDto {
  @ApiProperty() accessToken!: string;
  @ApiProperty() refreshToken!: string;
  @ApiProperty() expiresIn!: number;
  @ApiProperty() tokenType!: string;
}

export class AuthResponseDto {
  @ApiProperty({ type: AuthUserDto }) user!: AuthUserDto;
  @ApiProperty({ type: AuthTokensDto }) tokens!: AuthTokensDto;
}

export class MessageResponseDto {
  @ApiProperty() message!: string;
}
