import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import {
  ContentChannel,
  ContentGenerationStatus,
  SystemRole,
} from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { ContentService } from './content.service';
import {
  ContentGenerationDto,
  ContentTemplateDto,
} from './dto/content-response.dto';
import {
  CreateContentTemplateDto,
  UpdateContentTemplateDto,
} from './dto/content-template.dto';
import { GenerateContentDto } from './dto/generate-content.dto';
import { ScheduleContentDto } from './dto/schedule-content.dto';
import { UpdateGenerationDto } from './dto/update-generation.dto';

@ApiBearerAuth()
@ApiTags('content')
@Controller('brands/:brandId/content')
export class ContentController {
  constructor(private readonly service: ContentService) {}

  // ---------- GENERATIONS ----------
  @Post('generate')
  @Roles(SystemRole.EDITOR)
  @ApiParam({ name: 'brandId', format: 'uuid' })
  @ApiOperation({ summary: 'Generate content for selected channel using brand context + AI' })
  @ApiResponse({ status: 201, type: ContentGenerationDto })
  generate(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: GenerateContentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    return this.service.generate(brandId, dto, actor);
  }

  @Get()
  @ApiQuery({ name: 'channel', required: false, enum: ContentChannel })
  @ApiQuery({ name: 'status', required: false, enum: ContentGenerationStatus })
  @ApiQuery({ name: 'take', required: false, type: Number })
  @ApiOperation({ summary: 'List content generations for brand' })
  @ApiResponse({ status: 200, type: [ContentGenerationDto] })
  list(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('channel') channel?: ContentChannel,
    @Query('status') status?: ContentGenerationStatus,
    @Query('take') take?: string,
  ): Promise<ContentGenerationDto[]> {
    return this.service.list(brandId, actor, {
      channel,
      status,
      take: take ? Number(take) : undefined,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get content generation by id' })
  @ApiResponse({ status: 200, type: ContentGenerationDto })
  findOne(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    return this.service.findOne(brandId, id, actor);
  }

  @Patch(':id')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Edit generated content (manual revisions)' })
  update(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateGenerationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    return this.service.update(brandId, id, dto, actor);
  }

  @Delete(':id')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete generation' })
  remove(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.remove(brandId, id, actor);
  }

  @Post(':id/approve')
  @Roles(SystemRole.MANAGER)
  @ApiOperation({ summary: 'Approve content (Manager+)' })
  @ApiResponse({ status: 200, type: ContentGenerationDto })
  approve(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    return this.service.approve(brandId, id, actor);
  }

  @Post(':id/unapprove')
  @Roles(SystemRole.MANAGER)
  @ApiOperation({ summary: 'Revoke approval' })
  @ApiResponse({ status: 200, type: ContentGenerationDto })
  unapprove(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    return this.service.unapprove(brandId, id, actor);
  }

  @Post(':id/schedule')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Schedule content for future publish' })
  @ApiResponse({ status: 200, type: ContentGenerationDto })
  schedule(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ScheduleContentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    return this.service.schedule(brandId, id, dto, actor);
  }

  @Post(':id/unschedule')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Cancel scheduled publish' })
  @ApiResponse({ status: 200, type: ContentGenerationDto })
  unschedule(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentGenerationDto> {
    return this.service.unschedule(brandId, id, actor);
  }

  // ---------- TEMPLATES ----------
  @Post('templates')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Create reusable content template' })
  @ApiResponse({ status: 201, type: ContentTemplateDto })
  createTemplate(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: CreateContentTemplateDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentTemplateDto> {
    return this.service.createTemplate(brandId, dto, actor);
  }

  @Get('templates')
  @ApiQuery({ name: 'channel', required: false, enum: ContentChannel })
  @ApiOperation({ summary: 'List templates for brand (brand-specific + org-wide)' })
  @ApiResponse({ status: 200, type: [ContentTemplateDto] })
  listTemplates(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('channel') channel?: ContentChannel,
  ): Promise<ContentTemplateDto[]> {
    return this.service.listTemplates(brandId, actor, channel);
  }

  @Patch('templates/:templateId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Update template' })
  updateTemplate(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @Body() dto: UpdateContentTemplateDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ContentTemplateDto> {
    return this.service.updateTemplate(brandId, templateId, dto, actor);
  }

  @Delete('templates/:templateId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete template' })
  removeTemplate(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('templateId', new ParseUUIDPipe()) templateId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.service.removeTemplate(brandId, templateId, actor);
  }
}
