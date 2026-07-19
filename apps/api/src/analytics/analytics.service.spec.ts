import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { SystemRole } from '@prisma/client';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG = '00000000-0000-0000-0000-000000000001';
const BRAND = '00000000-0000-0000-0000-000000000002';

const actor: AuthenticatedUser = {
  id: '00000000-0000-0000-0000-0000000000aa',
  organizationId: ORG,
  email: 'a@x.com',
  roles: [SystemRole.VIEWER],
  permissions: [],
};

const makePrisma = () => ({
  $queryRaw: jest.fn(),
  $transaction: jest.fn(),
  brand: { findFirst: jest.fn() },
  analyticsEvent: {
    create: jest.fn(),
    createMany: jest.fn(),
    aggregate: jest.fn(),
    count: jest.fn(),
    groupBy: jest.fn(),
  },
  contentGeneration: { findMany: jest.fn() },
  dailyMetric: { upsert: jest.fn() },
});

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prisma: ReturnType<typeof makePrisma>;

  beforeEach(async () => {
    prisma = makePrisma();
    const mod = await Test.createTestingModule({
      providers: [AnalyticsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = mod.get(AnalyticsService);
  });

  describe('track', () => {
    it('rejects unknown brand', async () => {
      prisma.brand.findFirst.mockResolvedValue(null);
      await expect(
        service.track({ eventName: 'reach.pageview', brandId: BRAND }, actor),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('persists with classified type', async () => {
      prisma.analyticsEvent.create.mockResolvedValue({ id: 'ev1' });
      const out = await service.track(
        { eventName: 'reach.pageview', value: 0 },
        actor,
      );
      expect(out.id).toBe('ev1');
      expect(prisma.analyticsEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          eventName: 'reach.pageview',
          eventType: 'reach',
          organizationId: ORG,
        }),
        select: { id: true },
      });
    });

    it('classifies unknown event with provided eventType fallback', async () => {
      prisma.analyticsEvent.create.mockResolvedValue({ id: 'ev2' });
      await service.track({ eventName: 'custom.thing', eventType: 'custom' }, actor);
      expect(prisma.analyticsEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ eventType: 'custom' }),
        select: { id: true },
      });
    });
  });

  describe('trackBatch', () => {
    it('accepts empty list', async () => {
      const out = await service.trackBatch({ events: [] }, actor);
      expect(out).toEqual({ inserted: 0 });
    });

    it('rejects batch > 500', async () => {
      const events = Array.from({ length: 501 }, () => ({ eventName: 'x' }));
      await expect(service.trackBatch({ events } as never, actor)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('insertMany with createMany', async () => {
      prisma.analyticsEvent.createMany.mockResolvedValue({ count: 2 });
      const out = await service.trackBatch(
        { events: [{ eventName: 'a' }, { eventName: 'b' }] },
        actor,
      );
      expect(out.inserted).toBe(2);
    });
  });

  describe('summary', () => {
    it('computes derived rates', async () => {
      prisma.analyticsEvent.aggregate
        .mockResolvedValueOnce({ _count: { _all: 1000 } })
        .mockResolvedValueOnce({ _sum: { value: 1250.5 } });
      prisma.analyticsEvent.count
        .mockResolvedValueOnce(50)
        .mockResolvedValueOnce(20)
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(800);

      const out = await service.summary({}, actor);
      expect(out.reach).toBe(1000);
      expect(out.engagement).toBe(50);
      expect(out.impressions).toBe(800);
      expect(out.engagementRate).toBeCloseTo(50 / 800, 4);
      expect(out.leads).toBe(20);
      expect(out.conversions).toBe(5);
      expect(out.conversionRate).toBeCloseTo(5 / 20, 4);
      expect(out.revenueCents).toBe(125050);
    });

    it('returns 0 rates when divisor 0', async () => {
      prisma.analyticsEvent.aggregate
        .mockResolvedValueOnce({ _count: { _all: 0 } })
        .mockResolvedValueOnce({ _sum: { value: null } });
      prisma.analyticsEvent.count.mockResolvedValue(0);
      const out = await service.summary({}, actor);
      expect(out.engagementRate).toBe(0);
      expect(out.conversionRate).toBe(0);
      expect(out.revenueCents).toBe(0);
    });
  });

  describe('leadsFunnel', () => {
    it('computes conversion ratios', async () => {
      prisma.analyticsEvent.count
        .mockResolvedValueOnce(100)
        .mockResolvedValueOnce(40)
        .mockResolvedValueOnce(10);
      const out = await service.leadsFunnel({}, actor);
      expect(out).toEqual({
        captured: 100,
        qualified: 40,
        converted: 10,
        captureToQualified: 0.4,
        qualifiedToConverted: 0.25,
      });
    });
  });

  describe('revenue', () => {
    it('computes gross/refund/net/AOV', async () => {
      prisma.analyticsEvent.aggregate
        .mockResolvedValueOnce({ _sum: { value: 5000 }, _count: { _all: 25 } })
        .mockResolvedValueOnce({ _sum: { value: 500 } });
      prisma.analyticsEvent.count.mockResolvedValue(25);
      const out = await service.revenue({}, actor);
      expect(out.grossCents).toBe(500000);
      expect(out.refundsCents).toBe(50000);
      expect(out.netCents).toBe(450000);
      expect(out.transactions).toBe(25);
      expect(out.averageOrderCents).toBe(20000);
    });
  });

  describe('contentPerformance', () => {
    it('rolls up events per entity + computes CTR + joins title', async () => {
      prisma.analyticsEvent.groupBy.mockResolvedValue([
        { entityId: 'c1', eventName: 'reach.impression', _count: { _all: 200 } },
        { entityId: 'c1', eventName: 'engagement.click', _count: { _all: 20 } },
        { entityId: 'c1', eventName: 'engagement.like', _count: { _all: 7 } },
        { entityId: 'c2', eventName: 'reach.impression', _count: { _all: 50 } },
      ]);
      prisma.contentGeneration.findMany.mockResolvedValue([
        { id: 'c1', title: 'Launch', channel: 'INSTAGRAM_POST', body: 'x' },
        { id: 'c2', title: null, channel: 'BLOG', body: 'Hello world this is the body' },
      ]);

      const out = await service.contentPerformance({}, actor);
      const c1 = out.find((r) => r.entityId === 'c1')!;
      expect(c1.impressions).toBe(200);
      expect(c1.clicks).toBe(20);
      expect(c1.ctr).toBe(0.1);
      expect(c1.title).toBe('Launch');
      const c2 = out.find((r) => r.entityId === 'c2')!;
      expect(c2.title).toContain('Hello world');
    });
  });

  describe('rollupDay', () => {
    it('upserts one row per (org,brand,metric)', async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          organization_id: ORG,
          brand_id: BRAND,
          metric: 'reach.pageview',
          count: 12n,
          unique_users: 4n,
          total_value: null,
        },
      ]);
      prisma.$transaction.mockResolvedValue([]);
      prisma.dailyMetric.upsert.mockResolvedValue({});
      const out = await service.rollupDay(new Date('2026-06-12T00:00:00Z'));
      expect(out.updated).toBe(1);
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});
