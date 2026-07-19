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
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SystemRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { BrandsService } from './brands.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
import { CreateBrandAssetMetaDto, UpdateBrandAssetDto } from './dto/brand-asset.dto';
import { CreateBrandColorDto, UpdateBrandColorDto } from './dto/brand-color.dto';
import { CreateBrandFontDto, UpdateBrandFontDto } from './dto/brand-font.dto';
import { CreateBrandGuidelineDto, UpdateBrandGuidelineDto } from './dto/brand-guideline.dto';
import { UpsertBrandVoiceDto } from './dto/brand-voice.dto';
import {
  BrandAssetDto,
  BrandColorDto,
  BrandDto,
  BrandFontDto,
  BrandGuidelineDto,
  BrandVoiceDto,
} from './dto/brand-response.dto';

@ApiBearerAuth()
@ApiTags('brands')
@Controller('brands')
export class BrandsController {
  constructor(private readonly service: BrandsService) {}

  // ---------- BRAND ----------
  @Post()
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Create brand' })
  @ApiResponse({ status: 201, type: BrandDto })
  create(@Body() dto: CreateBrandDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.create(dto, actor);
  }

  @Get()
  @ApiOperation({ summary: 'List brands in organization' })
  @ApiResponse({ status: 200, type: [BrandDto] })
  list(@CurrentUser() actor: AuthenticatedUser) {
    return this.service.list(actor);
  }

  @Get(':brandId')
  @ApiParam({ name: 'brandId', format: 'uuid' })
  @ApiOperation({ summary: 'Get brand' })
  @ApiResponse({ status: 200, type: BrandDto })
  findOne(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.findById(brandId, actor);
  }

  @Patch(':brandId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Update brand' })
  update(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: UpdateBrandDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.update(brandId, dto, actor);
  }

  @Delete(':brandId')
  @Roles(SystemRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete brand (Admin+)' })
  remove(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.remove(brandId, actor);
  }

  // ---------- LOGO ----------
  @Post(':brandId/logo')
  @Roles(SystemRole.EDITOR)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOperation({ summary: 'Upload brand logo (png/jpeg/svg/webp, max 5MB)' })
  @ApiResponse({ status: 201, type: BrandDto })
  uploadLogo(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.uploadLogo(brandId, file, actor);
  }

  // ---------- ASSETS ----------
  @Post(':brandId/assets')
  @Roles(SystemRole.EDITOR)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string', enum: ['LOGO', 'COLOR_PALETTE', 'FONT', 'GUIDELINE', 'TEMPLATE', 'IMAGE', 'DOCUMENT', 'OTHER'] },
        name: { type: 'string' },
      },
      required: ['file', 'type', 'name'],
    },
  })
  @ApiOperation({ summary: 'Upload brand asset (max 25MB)' })
  @ApiResponse({ status: 201, type: BrandAssetDto })
  uploadAsset(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() meta: CreateBrandAssetMetaDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.uploadAsset(brandId, file, meta, actor);
  }

  @Get(':brandId/assets')
  @ApiOperation({ summary: 'List brand assets' })
  @ApiResponse({ status: 200, type: [BrandAssetDto] })
  listAssets(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.listAssets(brandId, actor);
  }

  @Patch(':brandId/assets/:assetId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Update brand asset metadata' })
  updateAsset(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('assetId', new ParseUUIDPipe()) assetId: string,
    @Body() dto: UpdateBrandAssetDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.updateAsset(brandId, assetId, dto, actor);
  }

  @Delete(':brandId/assets/:assetId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete brand asset' })
  deleteAsset(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('assetId', new ParseUUIDPipe()) assetId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.deleteAsset(brandId, assetId, actor);
  }

  // ---------- COLORS ----------
  @Post(':brandId/colors')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Add brand color' })
  @ApiResponse({ status: 201, type: BrandColorDto })
  createColor(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: CreateBrandColorDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.createColor(brandId, dto, actor);
  }

  @Get(':brandId/colors')
  @ApiOperation({ summary: 'List brand colors' })
  @ApiResponse({ status: 200, type: [BrandColorDto] })
  listColors(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.listColors(brandId, actor);
  }

  @Patch(':brandId/colors/:colorId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Update brand color' })
  updateColor(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('colorId', new ParseUUIDPipe()) colorId: string,
    @Body() dto: UpdateBrandColorDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.updateColor(brandId, colorId, dto, actor);
  }

  @Delete(':brandId/colors/:colorId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete brand color' })
  deleteColor(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('colorId', new ParseUUIDPipe()) colorId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.deleteColor(brandId, colorId, actor);
  }

  // ---------- FONTS ----------
  @Post(':brandId/fonts')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Add brand font' })
  @ApiResponse({ status: 201, type: BrandFontDto })
  createFont(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: CreateBrandFontDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.createFont(brandId, dto, actor);
  }

  @Get(':brandId/fonts')
  @ApiOperation({ summary: 'List brand fonts' })
  @ApiResponse({ status: 200, type: [BrandFontDto] })
  listFonts(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.listFonts(brandId, actor);
  }

  @Patch(':brandId/fonts/:fontId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Update brand font' })
  updateFont(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('fontId', new ParseUUIDPipe()) fontId: string,
    @Body() dto: UpdateBrandFontDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.updateFont(brandId, fontId, dto, actor);
  }

  @Delete(':brandId/fonts/:fontId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete brand font' })
  deleteFont(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('fontId', new ParseUUIDPipe()) fontId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.deleteFont(brandId, fontId, actor);
  }

  // ---------- GUIDELINES ----------
  @Post(':brandId/guidelines')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Create brand guideline section' })
  @ApiResponse({ status: 201, type: BrandGuidelineDto })
  createGuideline(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: CreateBrandGuidelineDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.createGuideline(brandId, dto, actor);
  }

  @Get(':brandId/guidelines')
  @ApiOperation({ summary: 'List brand guidelines' })
  @ApiResponse({ status: 200, type: [BrandGuidelineDto] })
  listGuidelines(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.listGuidelines(brandId, actor);
  }

  @Patch(':brandId/guidelines/:guidelineId')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Update brand guideline (bumps version)' })
  updateGuideline(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('guidelineId', new ParseUUIDPipe()) guidelineId: string,
    @Body() dto: UpdateBrandGuidelineDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.updateGuideline(brandId, guidelineId, dto, actor);
  }

  @Delete(':brandId/guidelines/:guidelineId')
  @Roles(SystemRole.EDITOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete brand guideline' })
  deleteGuideline(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Param('guidelineId', new ParseUUIDPipe()) guidelineId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.deleteGuideline(brandId, guidelineId, actor);
  }

  // ---------- VOICE ----------
  @Put(':brandId/voice')
  @Roles(SystemRole.EDITOR)
  @ApiOperation({ summary: 'Upsert brand voice' })
  @ApiResponse({ status: 200, type: BrandVoiceDto })
  upsertVoice(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: UpsertBrandVoiceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.upsertVoice(brandId, dto, actor);
  }

  @Get(':brandId/voice')
  @ApiOperation({ summary: 'Get brand voice' })
  @ApiResponse({ status: 200, type: BrandVoiceDto })
  getVoice(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.getVoice(brandId, actor);
  }
}
