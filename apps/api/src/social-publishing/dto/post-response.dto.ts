import { ApiProperty } from '@nestjs/swagger';

export class SocialPostDto {
  @ApiProperty() id!: string;
  @ApiProperty() brandId!: string;
  @ApiProperty() socialAccountId!: string | null;
  @ApiProperty() platform!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true }) caption!: string | null;
  @ApiProperty({ type: [String] }) hashtags!: string[];
  @ApiProperty({ type: [String] }) mediaUrls!: string[];
  @ApiProperty({ nullable: true }) scheduledAt!: Date | null;
  @ApiProperty({ nullable: true }) publishedAt!: Date | null;
  @ApiProperty({ nullable: true }) externalPostId!: string | null;
  @ApiProperty({ nullable: true }) externalPostUrl!: string | null;
  @ApiProperty() attempts!: number;
  @ApiProperty({ nullable: true }) errorMessage!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class ConnectStartDto {
  @ApiProperty() url!: string;
  @ApiProperty() state!: string;
}

export class ConnectedAccountDto {
  @ApiProperty() id!: string;
  @ApiProperty() platform!: string;
  @ApiProperty() handle!: string;
  @ApiProperty() externalId!: string;
}
