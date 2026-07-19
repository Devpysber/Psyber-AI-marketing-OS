import { ApiProperty } from '@nestjs/swagger';
import { SocialPlatform } from '@prisma/client';
import { IsEnum, IsString, IsUrl, IsUUID } from 'class-validator';

export class StartConnectDto {
  @ApiProperty({ enum: SocialPlatform })
  @IsEnum(SocialPlatform)
  platform!: SocialPlatform;

  @ApiProperty()
  @IsUUID()
  brandId!: string;

  @ApiProperty()
  @IsUrl({ require_tld: false })
  redirectUri!: string;
}

export class OAuthCallbackDto {
  @ApiProperty()
  @IsString()
  code!: string;

  @ApiProperty()
  @IsString()
  state!: string;
}
