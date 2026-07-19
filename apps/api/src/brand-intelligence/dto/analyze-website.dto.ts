import { ApiProperty } from '@nestjs/swagger';
import { IsUrl } from 'class-validator';

export class AnalyzeWebsiteDto {
  @ApiProperty({ example: 'https://acme.com' })
  @IsUrl({ require_protocol: false, require_tld: true })
  url!: string;
}
