import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AssetType, ColorRole, FontRole, FontSource, SystemRole } from '@prisma/client';
import { BrandsService } from './brands.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG_ID = '00000000-0000-0000-0000-000000000001';
const BRAND_ID = '00000000-0000-0000-0000-0000000000bb';
const CHILD_ID = '00000000-0000-0000-0000-0000000000cc';

const actor = (roles: SystemRole[]): AuthenticatedUser => ({
  id: '00000000-0000-0000-0000-0000000000aa',
  organizationId: ORG_ID,
  email: 'a@x.com',
  roles,
  permissions: [],
});

const file = (over: Partial<Express.Multer.File> = {}): Express.Multer.File =>
  ({
    buffer: Buffer.from('x'),
    mimetype: 'image/png',
    originalname: 'logo.png',
    size: 100,
    fieldname: 'file',
    encoding: '7bit',
    destination: '',
    filename: 'logo.png',
    path: '',
    stream: undefined as never,
    ...over,
  }) as Express.Multer.File;

const makePrisma = () => ({
  $transaction: jest.fn(),
  brand: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
  brandAsset: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  brandColor: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  brandFont: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  brandGuideline: {
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  brandVoice: { upsert: jest.fn(), findUnique: jest.fn() },
});

const makeStorage = () => ({
  upload: jest.fn().mockResolvedValue({
    key: 'k',
    url: 'https://s3/k',
    sizeBytes: 100,
    mimeType: 'image/png',
  }),
  delete: jest.fn(),
});

describe('BrandsService', () => {
  let service: BrandsService;
  let prisma: ReturnType<typeof makePrisma>;
  let storage: ReturnType<typeof makeStorage>;

  beforeEach(async () => {
    prisma = makePrisma();
    storage = makeStorage();
    const mod = await Test.createTestingModule({
      providers: [
        BrandsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = mod.get(BrandsService);
  });

  const brand = {
    id: BRAND_ID,
    organizationId: ORG_ID,
    slug: 'acme',
    name: 'Acme',
    domain: null,
    industry: null,
    description: null,
    logoUrl: null,
    primaryColor: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  // ---------- BRAND ----------
  describe('create', () => {
    it('rejects viewer', async () => {
      await expect(
        service.create({ slug: 'a', name: 'A' }, actor([SystemRole.VIEWER])),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects duplicate slug in org', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: 'x' });
      await expect(
        service.create({ slug: 'a', name: 'A' }, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates brand scoped to org', async () => {
      prisma.brand.findFirst.mockResolvedValue(null);
      prisma.brand.create.mockResolvedValue(brand);
      const out = await service.create({ slug: 'acme', name: 'Acme' }, actor([SystemRole.EDITOR]));
      expect(out.id).toBe(BRAND_ID);
    });
  });

  describe('update', () => {
    it('rejects viewer', async () => {
      await expect(
        service.update(BRAND_ID, { name: 'X' }, actor([SystemRole.VIEWER])),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('404 on missing', async () => {
      prisma.brand.findFirst.mockResolvedValue(null);
      await expect(
        service.update(BRAND_ID, { name: 'X' }, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('requires ADMIN+', async () => {
      await expect(service.remove(BRAND_ID, actor([SystemRole.EDITOR]))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('soft-deletes', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brand.update.mockResolvedValue({});
      await service.remove(BRAND_ID, actor([SystemRole.ADMIN]));
      expect(prisma.brand.update).toHaveBeenCalledWith({
        where: { id: BRAND_ID },
        data: { deletedAt: expect.any(Date) },
      });
    });
  });

  // ---------- LOGO ----------
  describe('uploadLogo', () => {
    it('rejects oversized file', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      await expect(
        service.uploadLogo(
          BRAND_ID,
          file({ size: 10 * 1024 * 1024 }),
          actor([SystemRole.EDITOR]),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects disallowed mime', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      await expect(
        service.uploadLogo(BRAND_ID, file({ mimetype: 'application/pdf' }), actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('uploads + updates logoUrl + creates asset', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.$transaction.mockResolvedValue([{ id: 'a1' }, { ...brand, logoUrl: 'https://s3/k' }]);
      const out = await service.uploadLogo(BRAND_ID, file(), actor([SystemRole.EDITOR]));
      expect(storage.upload).toHaveBeenCalled();
      expect(out.logoUrl).toBe('https://s3/k');
    });
  });

  // ---------- ASSETS ----------
  describe('uploadAsset', () => {
    it('uploads asset', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandAsset.create.mockResolvedValue({
        id: CHILD_ID,
        type: AssetType.IMAGE,
        name: 'banner',
        url: 'https://s3/k',
        mimeType: 'image/png',
        sizeBytes: 100n,
        createdAt: new Date(),
      });
      const out = await service.uploadAsset(
        BRAND_ID,
        file(),
        { type: AssetType.IMAGE, name: 'banner' },
        actor([SystemRole.EDITOR]),
      );
      expect(out.id).toBe(CHILD_ID);
      expect(out.sizeBytes).toBe('100');
    });
  });

  describe('updateAsset / deleteAsset', () => {
    it('404 missing asset on update', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandAsset.findFirst.mockResolvedValue(null);
      await expect(
        service.updateAsset(BRAND_ID, CHILD_ID, { name: 'x' }, actor([SystemRole.EDITOR])),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('soft-deletes asset', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandAsset.findFirst.mockResolvedValue({ id: CHILD_ID });
      prisma.brandAsset.update.mockResolvedValue({});
      await service.deleteAsset(BRAND_ID, CHILD_ID, actor([SystemRole.EDITOR]));
      expect(prisma.brandAsset.update).toHaveBeenCalledWith({
        where: { id: CHILD_ID },
        data: { deletedAt: expect.any(Date) },
      });
    });
  });

  // ---------- COLORS ----------
  describe('createColor', () => {
    it('uppercases hex + persists', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandColor.create.mockResolvedValue({
        id: CHILD_ID,
        name: 'Primary',
        role: ColorRole.PRIMARY,
        hex: '#00FF00',
        rgb: null,
        cmyk: null,
        pantone: null,
        position: 0,
      });
      const out = await service.createColor(
        BRAND_ID,
        { name: 'Primary', role: ColorRole.PRIMARY, hex: '#00ff00' },
        actor([SystemRole.EDITOR]),
      );
      expect(prisma.brandColor.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ hex: '#00FF00' }) }),
      );
      expect(out.hex).toBe('#00FF00');
    });

    it('translates P2002 to Conflict', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandColor.create.mockRejectedValue({ code: 'P2002' });
      await expect(
        service.createColor(
          BRAND_ID,
          { name: 'Primary', role: ColorRole.PRIMARY, hex: '#000000' },
          actor([SystemRole.EDITOR]),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  // ---------- FONTS ----------
  describe('createFont', () => {
    it('creates google font', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandFont.create.mockResolvedValue({
        id: CHILD_ID,
        family: 'Inter',
        role: FontRole.BODY,
        source: FontSource.GOOGLE,
        url: null,
        weights: [400, 700],
        fallback: null,
        position: 0,
      });
      const out = await service.createFont(
        BRAND_ID,
        { family: 'Inter', role: FontRole.BODY, source: FontSource.GOOGLE, weights: [400, 700] },
        actor([SystemRole.EDITOR]),
      );
      expect(out.family).toBe('Inter');
    });
  });

  // ---------- GUIDELINES ----------
  describe('updateGuideline', () => {
    it('increments version', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandGuideline.findFirst.mockResolvedValue({ id: CHILD_ID });
      prisma.brandGuideline.update.mockResolvedValue({
        id: CHILD_ID,
        section: 'tone',
        title: 'Tone',
        content: 'x',
        position: 0,
        version: 2,
        updatedAt: new Date(),
      });
      const out = await service.updateGuideline(
        BRAND_ID,
        CHILD_ID,
        { content: 'new' },
        actor([SystemRole.EDITOR]),
      );
      expect(prisma.brandGuideline.update).toHaveBeenCalledWith({
        where: { id: CHILD_ID },
        data: expect.objectContaining({ version: { increment: 1 } }),
      });
      expect(out.version).toBe(2);
    });
  });

  // ---------- VOICE ----------
  describe('upsertVoice', () => {
    it('persists examples + lists', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandVoice.upsert.mockResolvedValue({
        tone: 'Friendly',
        style: null,
        personality: null,
        doList: ['be concise'],
        dontList: ['use slang'],
        examples: [{ text: 'hi' }],
        updatedAt: new Date(),
      });
      const out = await service.upsertVoice(
        BRAND_ID,
        {
          tone: 'Friendly',
          doList: ['be concise'],
          dontList: ['use slang'],
          examples: [{ text: 'hi' }],
        },
        actor([SystemRole.EDITOR]),
      );
      expect(out.tone).toBe('Friendly');
      expect(out.examples).toEqual([{ text: 'hi' }]);
    });
  });

  describe('getVoice', () => {
    it('returns null when missing', async () => {
      prisma.brand.findFirst.mockResolvedValue(brand);
      prisma.brandVoice.findUnique.mockResolvedValue(null);
      const out = await service.getVoice(BRAND_ID, actor([SystemRole.VIEWER]));
      expect(out).toBeNull();
    });
  });
});
