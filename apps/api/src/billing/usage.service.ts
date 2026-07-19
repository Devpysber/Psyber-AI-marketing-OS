import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AiCreditReason, type Prisma, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import type { AdjustCreditsDto, RecordUsageDto } from './dto/credits.dto';
import type { CreditLedgerEntryDto, UsageRowDto } from './dto/response.dto';

export class QuotaExceededError extends BadRequestException {
  constructor(metric: string, used: number, limit: number) {
    super({ statusCode: 400, code: 'QUOTA_EXCEEDED', metric, used, limit });
  }
}

export class InsufficientCreditsError extends BadRequestException {
  constructor(required: number, balance: number) {
    super({ statusCode: 400, code: 'INSUFFICIENT_CREDITS', required, balance });
  }
}

@Injectable()
export class UsageService {
  private readonly logger = new Logger(UsageService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------- USAGE METERS ----------
  async recordUsage(
    organizationId: string,
    dto: RecordUsageDto,
  ): Promise<{ count: number; limit: number | null }> {
    const period = this.currentPeriod(organizationId);
    const { start, end, subscription, limits } = await this.loadPeriodContext(organizationId, period);

    const limit = limits[dto.metric] ?? null;
    const existing = await this.prisma.usageRecord.findUnique({
      where: {
        organizationId_metric_periodStart: {
          organizationId,
          metric: dto.metric,
          periodStart: start,
        },
      },
    });
    const projected = (existing?.count ?? 0) + dto.amount;
    if (limit !== null && projected > limit) {
      throw new QuotaExceededError(dto.metric, existing?.count ?? 0, limit);
    }

    const updated = await this.prisma.usageRecord.upsert({
      where: {
        organizationId_metric_periodStart: {
          organizationId,
          metric: dto.metric,
          periodStart: start,
        },
      },
      create: {
        organizationId,
        subscriptionId: subscription?.id ?? null,
        metric: dto.metric,
        periodStart: start,
        periodEnd: end,
        count: dto.amount,
        metadata: dto.referenceId
          ? ({ refId: dto.referenceId, refType: dto.referenceType } as Prisma.InputJsonValue)
          : ({} as Prisma.InputJsonValue),
      },
      update: { count: { increment: dto.amount }, periodEnd: end },
    });

    return { count: updated.count, limit };
  }

  async listUsage(organizationId: string): Promise<UsageRowDto[]> {
    const { start, end, limits } = await this.loadPeriodContext(organizationId, this.currentPeriod(organizationId));
    const rows = await this.prisma.usageRecord.findMany({
      where: { organizationId, periodStart: start },
      orderBy: { metric: 'asc' },
    });
    const known = new Set(rows.map((r) => r.metric));
    const out: UsageRowDto[] = rows.map((r) => ({
      metric: r.metric,
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      count: r.count,
      limit: limits[r.metric] ?? null,
    }));
    for (const [metric, limit] of Object.entries(limits)) {
      if (!known.has(metric)) {
        out.push({ metric, periodStart: start, periodEnd: end, count: 0, limit });
      }
    }
    return out.sort((a, b) => a.metric.localeCompare(b.metric));
  }

  async checkQuota(
    organizationId: string,
    metric: string,
    amount = 1,
  ): Promise<{ ok: boolean; remaining: number | null }> {
    const { start, limits } = await this.loadPeriodContext(organizationId, this.currentPeriod(organizationId));
    const limit = limits[metric] ?? null;
    if (limit === null) return { ok: true, remaining: null };
    const existing = await this.prisma.usageRecord.findUnique({
      where: { organizationId_metric_periodStart: { organizationId, metric, periodStart: start } },
    });
    const used = existing?.count ?? 0;
    return { ok: used + amount <= limit, remaining: limit - used };
  }

  // ---------- AI CREDITS ----------
  async getBalance(organizationId: string): Promise<{ balance: number; subscriptionId: string | null }> {
    const sub = await this.activeSubscription(organizationId);
    return { balance: sub?.aiCreditsBalance ?? 0, subscriptionId: sub?.id ?? null };
  }

  async listLedger(organizationId: string, take = 50): Promise<CreditLedgerEntryDto[]> {
    const rows = await this.prisma.aiCreditLedger.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 500),
    });
    return rows.map((r) => ({
      id: r.id,
      reason: r.reason,
      delta: r.delta,
      balanceAfter: r.balanceAfter,
      referenceType: r.referenceType,
      referenceId: r.referenceId,
      createdAt: r.createdAt,
    }));
  }

  async adjustCredits(
    organizationId: string,
    dto: AdjustCreditsDto,
    actor: AuthenticatedUser | null,
  ): Promise<{ balance: number }> {
    if (dto.delta === 0) throw new BadRequestException('delta must be non-zero');
    return this.applyDelta(organizationId, {
      delta: dto.delta,
      reason: dto.reason,
      referenceType: dto.referenceType,
      referenceId: dto.referenceId,
      createdById: actor?.id,
    });
  }

  /** Used by AI service before running a generation. */
  async reserveCredits(
    organizationId: string,
    args: { amount: number; referenceType?: string; referenceId?: string },
  ): Promise<void> {
    if (args.amount <= 0) return;
    await this.prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.findFirst({
        where: { organizationId, status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] } },
        orderBy: { createdAt: 'desc' },
      });
      const balance = sub?.aiCreditsBalance ?? 0;
      if (balance < args.amount) throw new InsufficientCreditsError(args.amount, balance);
      const newBalance = balance - args.amount;
      if (sub) {
        await tx.subscription.update({ where: { id: sub.id }, data: { aiCreditsBalance: newBalance } });
      }
      await tx.aiCreditLedger.create({
        data: {
          organizationId,
          subscriptionId: sub?.id ?? null,
          reason: AiCreditReason.USAGE_DEBIT,
          delta: -args.amount,
          balanceAfter: newBalance,
          referenceType: args.referenceType,
          referenceId: args.referenceId,
        },
      });
    });
  }

  /** Refund credits when a previously reserved generation failed. */
  async refundCredits(
    organizationId: string,
    args: { amount: number; referenceType?: string; referenceId?: string },
  ): Promise<void> {
    if (args.amount <= 0) return;
    await this.applyDelta(organizationId, {
      delta: args.amount,
      reason: AiCreditReason.REFUND,
      referenceType: args.referenceType,
      referenceId: args.referenceId,
    });
  }

  /** Resets meters + refills plan credits when subscription renews. */
  async refillForNewPeriod(subscriptionId: string): Promise<void> {
    const sub = await this.prisma.subscription.findUnique({
      where: { id: subscriptionId },
      include: { plan: true },
    });
    if (!sub) throw new NotFoundException('subscription not found');
    if (sub.plan.aiCreditsIncluded <= 0) return;

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.subscription.update({
        where: { id: subscriptionId },
        data: {
          aiCreditsBalance: sub.plan.aiCreditsIncluded,
          aiCreditsRefilledAt: new Date(),
        },
      });
      await tx.aiCreditLedger.create({
        data: {
          organizationId: sub.organizationId,
          subscriptionId: sub.id,
          reason: AiCreditReason.PLAN_REFILL,
          delta: sub.plan.aiCreditsIncluded - sub.aiCreditsBalance,
          balanceAfter: updated.aiCreditsBalance,
        },
      });
    });
  }

  // ---------- internals ----------
  private async applyDelta(
    organizationId: string,
    args: {
      delta: number;
      reason: AiCreditReason;
      referenceType?: string;
      referenceId?: string;
      createdById?: string;
    },
  ): Promise<{ balance: number }> {
    return this.prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.findFirst({
        where: { organizationId, status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] } },
        orderBy: { createdAt: 'desc' },
      });
      const before = sub?.aiCreditsBalance ?? 0;
      const after = before + args.delta;
      if (after < 0) throw new InsufficientCreditsError(-args.delta, before);

      if (sub) {
        await tx.subscription.update({ where: { id: sub.id }, data: { aiCreditsBalance: after } });
      }
      await tx.aiCreditLedger.create({
        data: {
          organizationId,
          subscriptionId: sub?.id ?? null,
          reason: args.reason,
          delta: args.delta,
          balanceAfter: after,
          referenceType: args.referenceType,
          referenceId: args.referenceId,
          createdById: args.createdById,
        },
      });
      return { balance: after };
    });
  }

  private async activeSubscription(organizationId: string) {
    return this.prisma.subscription.findFirst({
      where: {
        organizationId,
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async loadPeriodContext(organizationId: string, period: { start: Date; end: Date }) {
    const sub = await this.prisma.subscription.findFirst({
      where: {
        organizationId,
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] },
      },
      include: { plan: true },
    });
    const limits = (sub?.plan?.meterLimits ?? {}) as Record<string, number>;
    const start = sub?.currentPeriodStart ?? period.start;
    const end = sub?.currentPeriodEnd ?? period.end;
    return { start, end, subscription: sub, limits };
  }

  private currentPeriod(_organizationId: string): { start: Date; end: Date } {
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return { start, end };
  }
}
