import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssetType,
  type Prisma,
  SystemRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import type { CreateBrandDto } from './dto/create-brand.dto';
import type { UpdateBrandDto } from './dto/update-brand.dto';
import type { CreateBrandColorDto, UpdateBrandColorDto } from './dto/brand-color.dto';
import type { CreateBrandFontDto, UpdateBrandFontDto } from './dto/brand-font.dto';
import type { CreateBrandGuidelineDto, UpdateBrandGuidelineDto } from './dto/brand-guideline.dto';
import type { UpsertBrandVoiceDto } from './dto/brand-voice.dto';
import type { CreateBrandAssetMetaDto, UpdateBrandAssetDto } from './dto/brand-asset.dto';
import type {
  BrandAssetDto,
  BrandColorDto,
  BrandDto,
  BrandFontDto,
  BrandGuidelineDto,
  BrandVoiceDto,
} from './dto/brand-response.dto';

const ALLOWED_LOGO_MIMES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const MAX_ASSET_BYTES = 25 * 1024 * 1024;
const MUTATE_ROLES = [SystemRole.OWNER, SystemRole.ADMIN, SystemRole.MANAGER, SystemRole.EDITOR];

interface UploadedFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

@Injectable()
export class BrandsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ---------- BRAND CRUD ----------
  async create(dto: CreateBrandDto, actor: AuthenticatedUser): Promise<BrandDto> {
    this.assertRole(actor, MUTATE_ROLES);
    const existing = await this.prisma.brand.findFirst({
      where: { organizationId: actor.organizationId, slug: dto.slug },
    });
    if (existing) throw new ConflictException('brand slug taken in organization');

    const brand = await this.prisma.brand.create({
      data: {
        organizationId: actor.organizationId,
        slug: dto.slug,
        name: dto.name,
        domain: dto.domain,
        industry: dto.industry,
        description: dto.description,
        primaryColor: dto.primaryColor,
      },
    });
    return this.toBrandDto(brand);
  }

  async list(actor: AuthenticatedUser): Promise<BrandDto[]> {
    const rows = await this.prisma.brand.findMany({
      where: { organizationId: actor.organizationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((b) => this.toBrandDto(b));
  }

  async findById(brandId: string, actor: AuthenticatedUser): Promise<BrandDto> {
    const brand = await this.loadBrand(brandId, actor);
    return this.toBrandDto(brand);
  }

  async update(brandId: string, dto: UpdateBrandDto, actor: AuthenticatedUser): Promise<BrandDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);

    const data: Prisma.BrandUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.domain !== undefined) data.domain = dto.domain;
    if (dto.industry !== undefined) data.industry = dto.industry;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.primaryColor !== undefined) data.primaryColor = dto.primaryColor;

    const brand = await this.prisma.brand.update({ where: { id: brandId }, data });
    return this.toBrandDto(brand);
  }

  async remove(brandId: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, [SystemRole.OWNER, SystemRole.ADMIN]);
    await this.loadBrand(brandId, actor);
    await this.prisma.brand.update({
      where: { id: brandId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- LOGO ----------
  async uploadLogo(
    brandId: string,
    file: UploadedFile,
    actor: AuthenticatedUser,
  ): Promise<BrandDto> {
    this.assertRole(actor, MUTATE_ROLES);
    this.assertFile(file, ALLOWED_LOGO_MIMES, MAX_LOGO_BYTES, 'logo');
    await this.loadBrand(brandId, actor);

    const uploaded = await this.storage.upload({
      buffer: file.buffer,
      mimeType: file.mimetype,
      originalName: file.originalname,
      keyPrefix: `orgs/${actor.organizationId}/brands/${brandId}/logo`,
    });

    const [, brand] = await this.prisma.$transaction([
      this.prisma.brandAsset.create({
        data: {
          brandId,
          type: AssetType.LOGO,
          name: file.originalname,
          url: uploaded.url,
          mimeType: file.mimetype,
          sizeBytes: BigInt(uploaded.sizeBytes),
        },
      }),
      this.prisma.brand.update({
        where: { id: brandId },
        data: { logoUrl: uploaded.url },
      }),
    ]);
    return this.toBrandDto(brand);
  }

  // ---------- ASSETS ----------
  async uploadAsset(
    brandId: string,
    file: UploadedFile,
    meta: CreateBrandAssetMetaDto,
    actor: AuthenticatedUser,
  ): Promise<BrandAssetDto> {
    this.assertRole(actor, MUTATE_ROLES);
    this.assertFile(file, null, MAX_ASSET_BYTES, 'asset');
    await this.loadBrand(brandId, actor);

    const uploaded = await this.storage.upload({
      buffer: file.buffer,
      mimeType: file.mimetype,
      originalName: file.originalname,
      keyPrefix: `orgs/${actor.organizationId}/brands/${brandId}/assets`,
    });

    const asset = await this.prisma.brandAsset.create({
      data: {
        brandId,
        type: meta.type,
        name: meta.name,
        url: uploaded.url,
        mimeType: file.mimetype,
        sizeBytes: BigInt(uploaded.sizeBytes),
      },
    });
    return this.toAssetDto(asset);
  }

  async listAssets(brandId: string, actor: AuthenticatedUser): Promise<BrandAssetDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.brandAsset.findMany({
      where: { brandId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((a) => this.toAssetDto(a));
  }

  async updateAsset(
    brandId: string,
    assetId: string,
    dto: UpdateBrandAssetDto,
    actor: AuthenticatedUser,
  ): Promise<BrandAssetDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const asset = await this.prisma.brandAsset.findFirst({
      where: { id: assetId, brandId, deletedAt: null },
    });
    if (!asset) throw new NotFoundException('asset not found');
    const updated = await this.prisma.brandAsset.update({
      where: { id: assetId },
      data: { name: dto.name, type: dto.type },
    });
    return this.toAssetDto(updated);
  }

  async deleteAsset(brandId: string, assetId: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const asset = await this.prisma.brandAsset.findFirst({
      where: { id: assetId, brandId, deletedAt: null },
    });
    if (!asset) throw new NotFoundException('asset not found');
    await this.prisma.brandAsset.update({
      where: { id: assetId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- COLORS ----------
  async createColor(brandId: string, dto: CreateBrandColorDto, actor: AuthenticatedUser): Promise<BrandColorDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    try {
      const c = await this.prisma.brandColor.create({
        data: {
          brandId,
          name: dto.name,
          role: dto.role,
          hex: dto.hex.toUpperCase(),
          rgb: dto.rgb,
          cmyk: dto.cmyk,
          pantone: dto.pantone,
          position: dto.position ?? 0,
        },
      });
      return this.toColorDto(c);
    } catch (err) {
      throw this.translateUnique(err, 'color name already used in brand');
    }
  }

  async listColors(brandId: string, actor: AuthenticatedUser): Promise<BrandColorDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.brandColor.findMany({
      where: { brandId, deletedAt: null },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((c) => this.toColorDto(c));
  }

  async updateColor(
    brandId: string,
    colorId: string,
    dto: UpdateBrandColorDto,
    actor: AuthenticatedUser,
  ): Promise<BrandColorDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const found = await this.prisma.brandColor.findFirst({
      where: { id: colorId, brandId, deletedAt: null },
    });
    if (!found) throw new NotFoundException('color not found');
    const updated = await this.prisma.brandColor.update({
      where: { id: colorId },
      data: {
        ...dto,
        hex: dto.hex ? dto.hex.toUpperCase() : undefined,
      },
    });
    return this.toColorDto(updated);
  }

  async deleteColor(brandId: string, colorId: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const found = await this.prisma.brandColor.findFirst({
      where: { id: colorId, brandId, deletedAt: null },
    });
    if (!found) throw new NotFoundException('color not found');
    await this.prisma.brandColor.update({
      where: { id: colorId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- FONTS ----------
  async createFont(brandId: string, dto: CreateBrandFontDto, actor: AuthenticatedUser): Promise<BrandFontDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    try {
      const f = await this.prisma.brandFont.create({
        data: {
          brandId,
          family: dto.family,
          role: dto.role,
          source: dto.source,
          url: dto.url,
          weights: dto.weights ?? [],
          fallback: dto.fallback,
          licenseInfo: dto.licenseInfo,
          position: dto.position ?? 0,
        },
      });
      return this.toFontDto(f);
    } catch (err) {
      throw this.translateUnique(err, 'font family+role already exists');
    }
  }

  async listFonts(brandId: string, actor: AuthenticatedUser): Promise<BrandFontDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.brandFont.findMany({
      where: { brandId, deletedAt: null },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((f) => this.toFontDto(f));
  }

  async updateFont(
    brandId: string,
    fontId: string,
    dto: UpdateBrandFontDto,
    actor: AuthenticatedUser,
  ): Promise<BrandFontDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const found = await this.prisma.brandFont.findFirst({
      where: { id: fontId, brandId, deletedAt: null },
    });
    if (!found) throw new NotFoundException('font not found');
    const updated = await this.prisma.brandFont.update({
      where: { id: fontId },
      data: dto,
    });
    return this.toFontDto(updated);
  }

  async deleteFont(brandId: string, fontId: string, actor: AuthenticatedUser): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const found = await this.prisma.brandFont.findFirst({
      where: { id: fontId, brandId, deletedAt: null },
    });
    if (!found) throw new NotFoundException('font not found');
    await this.prisma.brandFont.update({
      where: { id: fontId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- GUIDELINES ----------
  async createGuideline(
    brandId: string,
    dto: CreateBrandGuidelineDto,
    actor: AuthenticatedUser,
  ): Promise<BrandGuidelineDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const g = await this.prisma.brandGuideline.create({
      data: {
        brandId,
        section: dto.section,
        title: dto.title,
        content: dto.content,
        position: dto.position ?? 0,
      },
    });
    return this.toGuidelineDto(g);
  }

  async listGuidelines(brandId: string, actor: AuthenticatedUser): Promise<BrandGuidelineDto[]> {
    await this.loadBrand(brandId, actor);
    const rows = await this.prisma.brandGuideline.findMany({
      where: { brandId, deletedAt: null },
      orderBy: [{ section: 'asc' }, { position: 'asc' }],
    });
    return rows.map((g) => this.toGuidelineDto(g));
  }

  async updateGuideline(
    brandId: string,
    guidelineId: string,
    dto: UpdateBrandGuidelineDto,
    actor: AuthenticatedUser,
  ): Promise<BrandGuidelineDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const found = await this.prisma.brandGuideline.findFirst({
      where: { id: guidelineId, brandId, deletedAt: null },
    });
    if (!found) throw new NotFoundException('guideline not found');
    const updated = await this.prisma.brandGuideline.update({
      where: { id: guidelineId },
      data: { ...dto, version: { increment: 1 } },
    });
    return this.toGuidelineDto(updated);
  }

  async deleteGuideline(
    brandId: string,
    guidelineId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const found = await this.prisma.brandGuideline.findFirst({
      where: { id: guidelineId, brandId, deletedAt: null },
    });
    if (!found) throw new NotFoundException('guideline not found');
    await this.prisma.brandGuideline.update({
      where: { id: guidelineId },
      data: { deletedAt: new Date() },
    });
  }

  // ---------- VOICE ----------
  async upsertVoice(
    brandId: string,
    dto: UpsertBrandVoiceDto,
    actor: AuthenticatedUser,
  ): Promise<BrandVoiceDto> {
    this.assertRole(actor, MUTATE_ROLES);
    await this.loadBrand(brandId, actor);
    const examples = (dto.examples ?? []) as Prisma.InputJsonValue;
    const voice = await this.prisma.brandVoice.upsert({
      where: { brandId },
      create: {
        brandId,
        tone: dto.tone,
        style: dto.style,
        personality: dto.personality,
        doList: dto.doList ?? [],
        dontList: dto.dontList ?? [],
        examples,
      },
      update: {
        tone: dto.tone,
        style: dto.style,
        personality: dto.personality,
        doList: dto.doList,
        dontList: dto.dontList,
        examples: dto.examples ? examples : undefined,
      },
    });
    return this.toVoiceDto(voice);
  }

  async getVoice(brandId: string, actor: AuthenticatedUser): Promise<BrandVoiceDto | null> {
    await this.loadBrand(brandId, actor);
    const voice = await this.prisma.brandVoice.findUnique({ where: { brandId } });
    return voice ? this.toVoiceDto(voice) : null;
  }

  // ---------- helpers ----------
  private async loadBrand(brandId: string, actor: AuthenticatedUser) {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!brand) throw new NotFoundException('brand not found');
    return brand;
  }

  private assertRole(actor: AuthenticatedUser, allowed: SystemRole[]): void {
    const has = actor.roles.some((r) => allowed.includes(r));
    if (!has) throw new ForbiddenException(`requires one of: ${allowed.join(', ')}`);
  }

  private assertFile(
    file: UploadedFile | undefined,
    allowedMimes: string[] | null,
    maxBytes: number,
    label: string,
  ): asserts file is UploadedFile {
    if (!file) throw new BadRequestException(`${label} file required`);
    if (file.size > maxBytes) {
      throw new BadRequestException(`${label} exceeds ${maxBytes} bytes`);
    }
    if (allowedMimes && !allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException(`${label} must be one of: ${allowedMimes.join(', ')}`);
    }
  }

  private translateUnique(err: unknown, msg: string): Error {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: string }).code === 'P2002'
    ) {
      return new ConflictException(msg);
    }
    return err as Error;
  }

  // ---------- dto mappers ----------
  private toBrandDto(b: {
    id: string;
    organizationId: string;
    slug: string;
    name: string;
    domain: string | null;
    industry: string | null;
    description: string | null;
    logoUrl: string | null;
    primaryColor: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): BrandDto {
    return {
      id: b.id,
      organizationId: b.organizationId,
      slug: b.slug,
      name: b.name,
      domain: b.domain,
      industry: b.industry,
      description: b.description,
      logoUrl: b.logoUrl,
      primaryColor: b.primaryColor,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    };
  }

  private toAssetDto(a: {
    id: string;
    type: AssetType;
    name: string;
    url: string;
    mimeType: string | null;
    sizeBytes: bigint | null;
    createdAt: Date;
  }): BrandAssetDto {
    return {
      id: a.id,
      type: a.type,
      name: a.name,
      url: a.url,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes !== null ? a.sizeBytes.toString() : null,
      createdAt: a.createdAt,
    };
  }

  private toColorDto(c: {
    id: string;
    name: string;
    role: string;
    hex: string;
    rgb: string | null;
    cmyk: string | null;
    pantone: string | null;
    position: number;
  }): BrandColorDto {
    return { ...c };
  }

  private toFontDto(f: {
    id: string;
    family: string;
    role: string;
    source: string;
    url: string | null;
    weights: number[];
    fallback: string | null;
    position: number;
  }): BrandFontDto {
    return { ...f };
  }

  private toGuidelineDto(g: {
    id: string;
    section: string;
    title: string;
    content: string;
    position: number;
    version: number;
    updatedAt: Date;
  }): BrandGuidelineDto {
    return { ...g };
  }

  private toVoiceDto(v: {
    tone: string | null;
    style: string | null;
    personality: string | null;
    doList: string[];
    dontList: string[];
    examples: unknown;
    updatedAt: Date;
  }): BrandVoiceDto {
    return {
      tone: v.tone,
      style: v.style,
      personality: v.personality,
      doList: v.doList,
      dontList: v.dontList,
      examples: Array.isArray(v.examples) ? v.examples : [],
      updatedAt: v.updatedAt,
    };
  }
}
