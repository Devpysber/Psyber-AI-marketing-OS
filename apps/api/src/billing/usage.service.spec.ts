import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AiCreditReason, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  InsufficientCreditsError,
  QuotaExceededError,
  UsageService,
} from './usage.service';

const ORG = '00000000-0000-0000-0000-000000000001';
const SUB = '00000000-0000-0000-0000-000000000002';

const makePrisma = () => ({
  $transaction: jest.fn(),
  subscription: { findFirst: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  usageRecord: { findUnique: jest.fn(), findMany: jest.fn(), upsert: jest.fn() },
  aiCreditLedger: { findMany: jest.fn(), create: jest.fn() },
});

describe('UsageService', () => {
  let service: UsageService;
  let prisma: ReturnType<typeof makePrisma>;

  beforeEach(async () => {
    prisma = makePrisma();
    const mod = await Test.createTestingModule({
      providers: [UsageService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = mod.get(UsageService);
  });

  // ---------- meters ----------
  describe('recordUsage', () => {
    it('rejects when projected usage exceeds plan limit', async () => {
      prisma.subscription.findFirst.mockResolvedValue({
        id: SUB,
        organizationId: ORG,
        plan: { meterLimits: { 'content.generated': 10 } },
        currentPeriodStart: new Date('2026-06-01'),
        currentPeriodEnd: new Date('2026-07-01'),
        status: SubscriptionStatus.ACTIVE,
      });
      prisma.usageRecord.findUnique.mockResolvedValue({ count: 9 });
      await expect(
        service.recordUsage(ORG, { metric: 'content.generated', amount: 2 }),
      ).rejects.toBeInstanceOf(QuotaExceededError);
    });

    it('increments on upsert when under limit', async () => {
      prisma.subscription.findFirst.mockResolvedValue({
        id: SUB,
        organizationId: ORG,
        plan: { meterLimits: { 'content.generated': 100 } },
        currentPeriodStart: new Date('2026-06-01'),
        currentPeriodEnd: new Date('2026-07-01'),
        status: SubscriptionStatus.ACTIVE,
      });
      prisma.usageRecord.findUnique.mockResolvedValue({ count: 5 });
      prisma.usageRecord.upsert.mockResolvedValue({ count: 8 });
      const out = await service.recordUsage(ORG, { metric: 'content.generated', amount: 3 });
      expect(out.count).toBe(8);
      expect(out.limit).toBe(100);
    });
  });

  describe('listUsage', () => {
    it('returns both recorded and zero-count limit rows', async () => {
      prisma.subscription.findFirst.mockResolvedValue({
        id: SUB,
        organizationId: ORG,
        plan: { meterLimits: { 'content.generated': 50, 'social.publishes': 100 } },
        currentPeriodStart: new Date('2026-06-01'),
        currentPeriodEnd: new Date('2026-07-01'),
        status: SubscriptionStatus.ACTIVE,
      });
      prisma.usageRecord.findMany.mockResolvedValue([
        {
          metric: 'content.generated',
          periodStart: new Date('2026-06-01'),
          periodEnd: new Date('2026-07-01'),
          count: 12,
        },
      ]);
      const out = await service.listUsage(ORG);
      expect(out.find((r) => r.metric === 'content.generated')?.count).toBe(12);
      expect(out.find((r) => r.metric === 'social.publishes')?.count).toBe(0);
    });
  });

  // ---------- credits ----------
  describe('reserveCredits', () => {
    it('rejects when balance insufficient', async () => {
      prisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          subscription: {
            findFirst: jest.fn().mockResolvedValue({ id: SUB, aiCreditsBalance: 5 }),
            update: jest.fn(),
          },
          aiCreditLedger: { create: jest.fn() },
        }),
      );
      await expect(service.reserveCredits(ORG, { amount: 10 })).rejects.toBeInstanceOf(
        InsufficientCreditsError,
      );
    });

    it('debits balance + writes ledger', async () => {
      const txSub = { findFirst: jest.fn().mockResolvedValue({ id: SUB, aiCreditsBalance: 100 }), update: jest.fn() };
      const txLedger = { create: jest.fn() };
      prisma.$transaction.mockImplementation(async (fn: any) =>
        fn({ subscription: txSub, aiCreditLedger: txLedger }),
      );
      await service.reserveCredits(ORG, { amount: 25 });
      expect(txSub.update).toHaveBeenCalledWith({ where: { id: SUB }, data: { aiCreditsBalance: 75 } });
      expect(txLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ delta: -25, balanceAfter: 75, reason: AiCreditReason.USAGE_DEBIT }),
      });
    });
  });

  describe('adjustCredits', () => {
    it('rejects zero delta', async () => {
      await expect(
        service.adjustCredits(ORG, { delta: 0, reason: AiCreditReason.TOPUP }, null),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects negative delta that would cross zero', async () => {
      prisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          subscription: {
            findFirst: jest.fn().mockResolvedValue({ id: SUB, aiCreditsBalance: 5 }),
            update: jest.fn(),
          },
          aiCreditLedger: { create: jest.fn() },
        }),
      );
      await expect(
        service.adjustCredits(ORG, { delta: -10, reason: AiCreditReason.ADJUSTMENT }, null),
      ).rejects.toBeInstanceOf(InsufficientCreditsError);
    });

    it('writes ledger entry with new balance', async () => {
      const update = jest.fn();
      const create = jest.fn();
      prisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          subscription: {
            findFirst: jest.fn().mockResolvedValue({ id: SUB, aiCreditsBalance: 100 }),
            update,
          },
          aiCreditLedger: { create },
        }),
      );
      const out = await service.adjustCredits(
        ORG,
        { delta: 50, reason: AiCreditReason.TOPUP },
        { id: 'u1', organizationId: ORG, email: 'a', roles: [], permissions: [] },
      );
      expect(out.balance).toBe(150);
      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({ delta: 50, balanceAfter: 150, reason: AiCreditReason.TOPUP, createdById: 'u1' }),
      });
    });
  });

  describe('refillForNewPeriod', () => {
    it('sets balance to plan included credits + ledger', async () => {
      prisma.subscription.findUnique.mockResolvedValue({
        id: SUB,
        organizationId: ORG,
        aiCreditsBalance: 100,
        plan: { aiCreditsIncluded: 2500 },
      });
      const update = jest.fn().mockResolvedValue({ aiCreditsBalance: 2500 });
      const create = jest.fn();
      prisma.$transaction.mockImplementation(async (fn: any) =>
        fn({ subscription: { update }, aiCreditLedger: { create } }),
      );
      await service.refillForNewPeriod(SUB);
      expect(update).toHaveBeenCalledWith({
        where: { id: SUB },
        data: expect.objectContaining({ aiCreditsBalance: 2500 }),
      });
      expect(create).toHaveBeenCalled();
    });
  });
});
