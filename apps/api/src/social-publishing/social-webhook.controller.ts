import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SocialPlatform } from '@prisma/client';
import type { Request } from 'express';
import { Public } from '../auth/decorators/public.decorator';
import { PublisherRegistry } from './publisher.registry';
import { SocialPublishingService } from './social-publishing.service';

@ApiTags('social-webhooks')
@Controller('webhooks/social')
export class SocialWebhookController {
  constructor(
    private readonly service: SocialPublishingService,
    private readonly registry: PublisherRegistry,
  ) {}

  @Public()
  @Get(':platform')
  @ApiOperation({ summary: 'Meta verify-token style webhook handshake (echo hub.challenge)' })
  verify(
    @Param('platform') platform: string,
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ): string {
    if (mode !== 'subscribe') throw new BadRequestException('invalid hub.mode');
    const expected = process.env[`${platform.toUpperCase()}_WEBHOOK_TOKEN`];
    if (!expected || token !== expected) throw new BadRequestException('verify token mismatch');
    return challenge;
  }

  @Public()
  @Post(':platform')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Inbound delivery webhook from platform' })
  async receive(
    @Param('platform') platformParam: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() req: Request,
    @Body() body: unknown,
  ): Promise<{ ok: true }> {
    const platform = platformParam.toUpperCase() as SocialPlatform;
    const publisher = this.registry.get(platform);
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(body ?? {});

    const verification = publisher.verifyWebhook({ rawBody, headers, query: req.query as never });

    await this.service.recordWebhook(platform, {
      eventType: verification.eventType,
      externalEventId: verification.externalEventId,
      externalPostId: verification.externalPostId,
      signatureValid: verification.valid,
      outcome: verification.outcome,
      payload: body,
    });

    return { ok: true };
  }
}
