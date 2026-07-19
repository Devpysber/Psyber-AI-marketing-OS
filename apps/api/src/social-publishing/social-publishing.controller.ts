import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ContentStatus, SystemRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { OAuthCallbackDto, StartConnectDto } from './dto/connect.dto';
import { CreateSocialPostDto } from './dto/create-post.dto';
import {
  ConnectedAccountDto,
  ConnectStartDto,
  SocialPostDto,
} from './dto/post-response.dto';
import { SocialPublishingService } from './social-publishing.service';

@ApiBearerAuth()
@ApiTags('social-publishing')
@Controller('social')
export class SocialPublishingController {
  constructor(private readonly service: SocialPublishingService) {}

  @Post('connect/start')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Begin OAuth flow for platform; returns provider URL' })
  @ApiResponse({ status: 201, type: ConnectStartDto })
  start(@Body() dto: StartConnectDto, @CurrentUser() actor: AuthenticatedUser): Promise<ConnectStartDto> {
    return this.service.startConnect(dto, actor);
  }

  @Public()
  @Post('connect/callback')
  @ApiOperation({ summary: 'OAuth callback: exchange code, persist tokens, upsert SocialAccount' })
  @ApiResponse({ status: 201, type: ConnectedAccountDto })
  callback(@Body() dto: OAuthCallbackDto): Promise<ConnectedAccountDto> {
    return this.service.completeConnect(dto.code, dto.state);
  }
}

@ApiBearerAuth()
@ApiTags('social-publishing')
@Controller('brands/:brandId/social')
export class BrandSocialController {
  constructor(private readonly service: SocialPublishingService) {}

  @Get('accounts')
  @ApiParam({ name: 'brandId', format: 'uuid' })
  @ApiOperation({ summary: 'List connected social accounts for brand' })
  @ApiResponse({ status: 200, type: [ConnectedAccountDto] })
  listAccounts(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ConnectedAccountDto[]> {
    return this.service.listAccounts(brandId, actor);
  }

  @Delete('accounts/:accountId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Disconnect (soft-delete) social account' })
  disconnect(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('accountId', new ParseUUIDPipe()) accountId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.disconnectAccount(brandId, accountId, actor);
  }

  @Post('posts')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Create + schedule (or publish immediately) a social post' })
  @ApiResponse({ status: 201, type: SocialPostDto })
  createPost(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: CreateSocialPostDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SocialPostDto> {
    return this.service.createPost(brandId, dto, actor);
  }

  @Get('posts')
  @ApiQuery({ name: 'status', required: false, enum: ContentStatus })
  @ApiOperation({ summary: 'List social posts for brand' })
  @ApiResponse({ status: 200, type: [SocialPostDto] })
  listPosts(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('status') status?: ContentStatus,
  ): Promise<SocialPostDto[]> {
    return this.service.list(brandId, actor, status);
  }

  @Post('posts/:postId/publish')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Publish immediately (overrides schedule)' })
  publishNow(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('postId', new ParseUUIDPipe()) postId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SocialPostDto> {
    return this.service.publishNow(brandId, postId, actor);
  }

  @Post('posts/:postId/retry')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Retry failed post' })
  retry(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('postId', new ParseUUIDPipe()) postId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SocialPostDto> {
    return this.service.retry(brandId, postId, actor);
  }

  @Delete('posts/:postId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cancel scheduled / failed post (soft delete)' })
  cancel(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('postId', new ParseUUIDPipe()) postId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.cancel(brandId, postId, actor);
  }
}
