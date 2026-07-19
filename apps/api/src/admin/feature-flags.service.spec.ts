import { Test } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { FeatureFlagsService } from './feature-flags.service';
import { PrismaService } from '../prisma/prisma.service';

const ORG = '00000000-0000-0000-0000-000000000001';
const actor = { id: 'u1' } as never;

const makePrisma = () => ({
  featureFlag: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  featureFlagAssignment: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    upsert: jest.fn(),
    delete: jest.fn(),
  },
  organization: { findMany: jest.fn(), findUnique: jest.fn() },
});

describe('FeatureFlagsService', () => {
  let service: FeatureFlagsService;
  let prisma: ReturnType<typeof makePrisma>;

  beforeEach(async () => {
    prisma = makePrisma();
    const mod = await Test.createTestingModule({
      providers: [FeatureFlagsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = mod.get(FeatureFlagsService);
  });

  describe('create', () => {
    it('translates P2002 to Conflict', async () => {
      prisma.featureFlag.create.mockRejectedValue({ code: 'P2002' });
      await expect(
        service.create({ key: 'a.b', name: 'A' }, actor),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('setAssignment', () => {
    it('404 when flag missing', async () => {
      prisma.featureFlag.findUnique.mockResolvedValue(null);
      await expect(
        service.setAssignment('x', { organizationId: ORG, enabled: true }, actor),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('upserts assignment', async () => {
      prisma.featureFlag.findUnique.mockResolvedValue({ key: 'x' });
      prisma.organization.findUnique.mockResolvedValue({ id: ORG, name: 'Acme' });
      prisma.featureFlagAssignment.upsert.mockResolvedValue({
        organizationId: ORG,
        enabled: true,
        createdAt: new Date(),
      });
      const out = await service.setAssignment(
        'x',
        { organizationId: ORG, enabled: true },
        actor,
      );
      expect(out.organizationName).toBe('Acme');
    });
  });

  describe('isEnabled', () => {
    it('override takes precedence', async () => {
      prisma.featureFlag.findUnique.mockResolvedValue({
        key: 'x',
        enabledGlobally: false,
        rolloutPercentage: 0,
      });
      prisma.featureFlagAssignment.findUnique.mockResolvedValue({ enabled: true });
      expect(await service.isEnabled('x', ORG)).toBe(true);
    });

    it('global flag wins when no override', async () => {
      prisma.featureFlag.findUnique.mockResolvedValue({
        key: 'x',
        enabledGlobally: true,
        rolloutPercentage: 0,
      });
      prisma.featureFlagAssignment.findUnique.mockResolvedValue(null);
      expect(await service.isEnabled('x', ORG)).toBe(true);
    });

    it('returns false when no flag', async () => {
      prisma.featureFlag.findUnique.mockResolvedValue(null);
      prisma.featureFlagAssignment.findUnique.mockResolvedValue(null);
      expect(await service.isEnabled('x', ORG)).toBe(false);
    });

    it('rollout bucketing is deterministic', async () => {
      prisma.featureFlag.findUnique.mockResolvedValue({
        key: 'x',
        enabledGlobally: false,
        rolloutPercentage: 100,
      });
      prisma.featureFlagAssignment.findUnique.mockResolvedValue(null);
      expect(await service.isEnabled('x', ORG)).toBe(true);
    });
  });
});
