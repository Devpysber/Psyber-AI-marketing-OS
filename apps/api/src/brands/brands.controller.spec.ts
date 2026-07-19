import { Test } from '@nestjs/testing';
import { AssetType, ColorRole, FontRole, FontSource, SystemRole } from '@prisma/client';
import { BrandsController } from './brands.controller';
import { BrandsService } from './brands.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG = '00000000-0000-0000-0000-000000000001';
const BRAND = '00000000-0000-0000-0000-000000000002';
const CHILD = '00000000-0000-0000-0000-000000000003';

const me: AuthenticatedUser = {
  id: '00000000-0000-0000-0000-0000000000aa',
  organizationId: ORG,
  email: 'me@x.com',
  roles: [SystemRole.OWNER],
  permissions: [],
};

const svc = {
  create: jest.fn(),
  list: jest.fn(),
  findById: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  uploadLogo: jest.fn(),
  uploadAsset: jest.fn(),
  listAssets: jest.fn(),
  updateAsset: jest.fn(),
  deleteAsset: jest.fn(),
  createColor: jest.fn(),
  listColors: jest.fn(),
  updateColor: jest.fn(),
  deleteColor: jest.fn(),
  createFont: jest.fn(),
  listFonts: jest.fn(),
  updateFont: jest.fn(),
  deleteFont: jest.fn(),
  createGuideline: jest.fn(),
  listGuidelines: jest.fn(),
  updateGuideline: jest.fn(),
  deleteGuideline: jest.fn(),
  upsertVoice: jest.fn(),
  getVoice: jest.fn(),
} as Record<string, jest.Mock>;

describe('BrandsController', () => {
  let controller: BrandsController;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      controllers: [BrandsController],
      providers: [{ provide: BrandsService, useValue: svc }],
    }).compile();
    controller = mod.get(BrandsController);
  });

  it('create forwards', async () => {
    await controller.create({ slug: 'a', name: 'A' } as never, me);
    expect(svc.create).toHaveBeenCalledWith({ slug: 'a', name: 'A' }, me);
  });

  it('list forwards', async () => {
    await controller.list(me);
    expect(svc.list).toHaveBeenCalledWith(me);
  });

  it('findOne forwards', async () => {
    await controller.findOne(BRAND, me);
    expect(svc.findById).toHaveBeenCalledWith(BRAND, me);
  });

  it('update forwards', async () => {
    await controller.update(BRAND, { name: 'X' } as never, me);
    expect(svc.update).toHaveBeenCalledWith(BRAND, { name: 'X' }, me);
  });

  it('remove forwards', async () => {
    await controller.remove(BRAND, me);
    expect(svc.remove).toHaveBeenCalledWith(BRAND, me);
  });

  it('uploadLogo forwards file + brandId', async () => {
    const f = { mimetype: 'image/png' } as Express.Multer.File;
    await controller.uploadLogo(BRAND, f, me);
    expect(svc.uploadLogo).toHaveBeenCalledWith(BRAND, f, me);
  });

  it('uploadAsset forwards meta', async () => {
    const f = { mimetype: 'image/png' } as Express.Multer.File;
    await controller.uploadAsset(BRAND, f, { type: AssetType.IMAGE, name: 'x' } as never, me);
    expect(svc.uploadAsset).toHaveBeenCalled();
  });

  it('createColor forwards', async () => {
    await controller.createColor(
      BRAND,
      { name: 'P', role: ColorRole.PRIMARY, hex: '#000' } as never,
      me,
    );
    expect(svc.createColor).toHaveBeenCalled();
  });

  it('updateColor forwards', async () => {
    await controller.updateColor(BRAND, CHILD, { hex: '#FFF' } as never, me);
    expect(svc.updateColor).toHaveBeenCalledWith(BRAND, CHILD, { hex: '#FFF' }, me);
  });

  it('createFont forwards', async () => {
    await controller.createFont(
      BRAND,
      { family: 'Inter', role: FontRole.BODY, source: FontSource.GOOGLE } as never,
      me,
    );
    expect(svc.createFont).toHaveBeenCalled();
  });

  it('createGuideline forwards', async () => {
    await controller.createGuideline(
      BRAND,
      { section: 'tone', title: 'Tone', content: 'be nice' } as never,
      me,
    );
    expect(svc.createGuideline).toHaveBeenCalled();
  });

  it('upsertVoice forwards', async () => {
    await controller.upsertVoice(BRAND, { tone: 'Friendly' } as never, me);
    expect(svc.upsertVoice).toHaveBeenCalledWith(BRAND, { tone: 'Friendly' }, me);
  });

  it('getVoice forwards', async () => {
    await controller.getVoice(BRAND, me);
    expect(svc.getVoice).toHaveBeenCalledWith(BRAND, me);
  });
});
