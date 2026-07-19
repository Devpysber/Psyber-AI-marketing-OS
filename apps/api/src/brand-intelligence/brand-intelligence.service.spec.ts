import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { NotFoundException } from '@nestjs/common';
import { IntelligenceJobStatus, SystemRole } from '@prisma/client';
import { BrandIntelligenceService } from './brand-intelligence.service';
import { BRAND_INTELLIGENCE_QUEUE } from './brand-intelligence.constants';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG = '00000000-0000-0000-0000-000000000001';
const BRAND = '00000000-0000-0000-0000-000000000002';
const JOB = '00000000-0000-0000-0000-000000000003';

const actor: AuthenticatedUser = {
  id: '00000000-0000-0000-0000-0000000000aa',
  organizationId: ORG,
  email: 'a@x.com',
  roles: [SystemRole.EDITOR],
  permissions: [],
};

const makePrisma = () => ({
  brand: { findFirst: jest.fn() },
  brandIntelligenceJob: {
    create: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
});

const makeQueue = () => ({
  add: jest.fn().mockResolvedValue({ id: 'bull-1' }),
  getJob: jest.fn(),
});

describe('BrandIntelligenceService', () => {
  let service: BrandIntelligenceService;
  let prisma: ReturnType<typeof makePrisma>;
  let queue: ReturnType<typeof makeQueue>;

  beforeEach(async () => {
    prisma = makePrisma();
    queue = makeQueue();
    const mod = await Test.createTestingModule({
      providers: [
        BrandIntelligenceService,
        { provide: PrismaService, useValue: prisma },
        { provide: getQueueToken(BRAND_INTELLIGENCE_QUEUE), useValue: queue },
      ],
    }).compile();
    service = mod.get(BrandIntelligenceService);
  });

  const job = {
    id: JOB,
    brandId: BRAND,
    url: 'https://acme.com/',
    status: IntelligenceJobStatus.QUEUED,
    attempts: 0,
    startedAt: null,
    completedAt: null,
    error: null,
    result: null,
    createdAt: new Date(),
    queueJobId: null,
  };

  describe('enqueue', () => {
    it('404 when brand missing', async () => {
      prisma.brand.findFirst.mockResolvedValue(null);
      await expect(
        service.enqueue(BRAND, { url: 'acme.com' }, actor),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('creates job row + adds to queue', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.brandIntelligenceJob.create.mockResolvedValue(job);
      prisma.brandIntelligenceJob.update.mockResolvedValue({ ...job, queueJobId: 'bull-1' });
      prisma.brandIntelligenceJob.findFirst.mockResolvedValue({ ...job, queueJobId: 'bull-1' });

      const res = await service.enqueue(BRAND, { url: 'acme.com' }, actor);
      expect(queue.add).toHaveBeenCalledWith(
        'analyze',
        expect.objectContaining({ jobId: JOB, brandId: BRAND, url: 'https://acme.com/' }),
        expect.objectContaining({
          attempts: 5,
          backoff: { type: 'exponential', delay: 10_000 },
        }),
      );
      expect(res.id).toBe(JOB);
    });

    it('marks failed when enqueue throws', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.brandIntelligenceJob.create.mockResolvedValue(job);
      queue.add.mockRejectedValueOnce(new Error('redis down'));
      prisma.brandIntelligenceJob.update.mockResolvedValue({});
      await expect(service.enqueue(BRAND, { url: 'acme.com' }, actor)).rejects.toThrow('redis down');
      expect(prisma.brandIntelligenceJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: JOB },
          data: expect.objectContaining({ status: IntelligenceJobStatus.FAILED }),
        }),
      );
    });
  });

  describe('findOne', () => {
    it('404 when missing', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.brandIntelligenceJob.findFirst.mockResolvedValue(null);
      await expect(service.findOne(BRAND, JOB, actor)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns dto', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.brandIntelligenceJob.findFirst.mockResolvedValue(job);
      const out = await service.findOne(BRAND, JOB, actor);
      expect(out.id).toBe(JOB);
    });
  });

  describe('cancel', () => {
    it('removes bull job + sets CANCELED', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.brandIntelligenceJob.findFirst.mockResolvedValue({ ...job, queueJobId: 'bull-1' });
      const bullJob = { remove: jest.fn().mockResolvedValue(undefined) };
      queue.getJob.mockResolvedValue(bullJob);
      prisma.brandIntelligenceJob.update.mockResolvedValue({ ...job, status: IntelligenceJobStatus.CANCELED });
      const out = await service.cancel(BRAND, JOB, actor);
      expect(bullJob.remove).toHaveBeenCalled();
      expect(out.status).toBe(IntelligenceJobStatus.CANCELED);
    });

    it('no-op when already completed', async () => {
      prisma.brand.findFirst.mockResolvedValue({ id: BRAND, organizationId: ORG });
      prisma.brandIntelligenceJob.findFirst.mockResolvedValue({
        ...job,
        status: IntelligenceJobStatus.COMPLETED,
      });
      const out = await service.cancel(BRAND, JOB, actor);
      expect(out.status).toBe(IntelligenceJobStatus.COMPLETED);
      expect(queue.getJob).not.toHaveBeenCalled();
    });
  });

  describe('processor hooks', () => {
    it('isCanceled reads status', async () => {
      prisma.brandIntelligenceJob.findUnique.mockResolvedValue({ status: IntelligenceJobStatus.CANCELED });
      expect(await service.isCanceled(JOB)).toBe(true);
    });

    it('markCompleted writes result', async () => {
      prisma.brandIntelligenceJob.update.mockResolvedValue({});
      await service.markCompleted(JOB, { foo: 'bar' } as never);
      expect(prisma.brandIntelligenceJob.update).toHaveBeenCalledWith({
        where: { id: JOB },
        data: expect.objectContaining({
          status: IntelligenceJobStatus.COMPLETED,
          result: { foo: 'bar' },
        }),
      });
    });
  });
});
