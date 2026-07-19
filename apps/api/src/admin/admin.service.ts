import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AdminListQueryDto, AdminRangeQueryDto, UpdateUserDto } from './dto/admin-query.dto';
import type {
  AdminAiUsageRowDto,
  AdminOrganizationDto,
  AdminUserDto,
  AuditLogRowDto,
  BillingOverviewDto,
} from './dto/response.dto';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- USERS ----------
  async listUsers(query: AdminListQueryDto): Promise<AdminUserDto[]> {
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (query.organizationId) where.organizationId = query.organizationId;
    if (query.q && query.q.trim()) {
      const q = query.q.trim();
      where.OR = [
        { email: { contains: q, mode: 'insensitive' } },
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
      ];
    }
    const rows = await this.prisma.user.findMany({
      where,
      include: { organization: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(query.take ?? 100, 500),
    });
    return rows.map((u) => ({
      id: u.id,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      organizationId: u.organizationId,
      organizationName: u.organization.name,
      status: u.status,
      isSuperAdmin: u.isSuperAdmin,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    }));
  }

  async updateUser(userId: string, dto: UpdateUserDto, actorId: string): Promise<AdminUserDto> {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organization: { select: { id: true, name: true } } },
    });
    if (!target || target.deletedAt) throw new NotFoundException('user not found');
    if (target.id === actorId && dto.isSuperAdmin === false) {
      throw new BadRequestException('cannot revoke super-admin from yourself');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { isSuperAdmin: dto.isSuperAdmin, status: dto.status },
      include: { organization: { select: { id: true, name: true } } },
    });
    return {
      id: updated.id,
      email: updated.email,
      firstName: updated.firstName,
      lastName: updated.lastName,
      organizationId: updated.organizationId,
      organizationName: updated.organization.name,
      status: updated.status,
      isSuperAdmin: updated.isSuperAdmin,
      lastLoginAt: updated.lastLoginAt,
      createdAt: updated.createdAt,
    };
  }

  // ---------- ORGS ----------
  async listOrganizations(query: AdminListQueryDto): Promise<AdminOrganizationDto[]> {
    const where: Prisma.OrganizationWhereInput = {};
    if (query.q && query.q.trim()) {
      const q = query.q.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
        { billingEmail: { contains: q, mode: 'insensitive' } },
      ];
    }
    const rows = await this.prisma.organization.findMany({
      where,
      include: {
        _count: { select: { users: true, brands: true } },
        subscriptions: {
          where: { deletedAt: null },
          include: { plan: { select: { tier: true } } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(query.take ?? 100, 500),
    });
    return rows.map((o) => {
      const sub = o.subscriptions[0];
      return {
        id: o.id,
        slug: o.slug,
        name: o.name,
        billingEmail: o.billingEmail,
        userCount: o._count.users,
        brandCount: o._count.brands,
        subscriptionStatus: sub?.status ?? null,
        planTier: sub?.plan?.tier ?? null,
        createdAt: o.createdAt,
        deletedAt: o.deletedAt,
      };
    });
  }

  async softDeleteOrg(orgId: string): Promise<void> {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) throw new NotFoundException('organization not found');
    if (org.deletedAt) return;
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { deletedAt: new Date() },
    });
  }

  async restoreOrg(orgId: string): Promise<void> {
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { deletedAt: null },
    });
  }

  // ---------- AI USAGE ----------
  async aiUsage(query: AdminRangeQueryDto): Promise<AdminAiUsageRowDto[]> {
    const range = this.resolveRange(query);
    const rows = await this.prisma.aiGeneration.groupBy({
      by: ['brandId'],
      where: {
        deletedAt: null,
        createdAt: { gte: range.from, lt: range.to },
      },
      _count: { _all: true },
      _sum: { tokensInput: true, tokensOutput: true, costCents: true },
    });
    if (rows.length === 0) return [];

    // map brand → org
    const brandIds = rows.map((r) => r.brandId).filter(Boolean);
    const brands = await this.prisma.brand.findMany({
      where: { id: { in: brandIds } },
      select: { id: true, organizationId: true, organization: { select: { name: true } } },
    });
    const brandToOrg = new Map(
      brands.map((b) => [b.id, { id: b.organizationId, name: b.organization.name }]),
    );

    const byOrg = new Map<string, AdminAiUsageRowDto>();
    for (const r of rows) {
      const meta = brandToOrg.get(r.brandId);
      if (!meta) continue;
      const cur =
        byOrg.get(meta.id) ??
        ({
          organizationId: meta.id,
          organizationName: meta.name,
          generations: 0,
          tokensInput: 0,
          tokensOutput: 0,
          costCents: 0,
        } satisfies AdminAiUsageRowDto);
      cur.generations += r._count._all;
      cur.tokensInput += r._sum.tokensInput ?? 0;
      cur.tokensOutput += r._sum.tokensOutput ?? 0;
      cur.costCents += r._sum.costCents ?? 0;
      byOrg.set(meta.id, cur);
    }
    return [...byOrg.values()].sort((a, b) => b.tokensInput + b.tokensOutput - (a.tokensInput + a.tokensOutput));
  }

  // ---------- BILLING ----------
  async billingOverview(): Promise<BillingOverviewDto> {
    const [active, trialing, pastDue, canceled, byTier, last30dRevenue] = await Promise.all([
      this.prisma.subscription.findMany({
        where: { status: SubscriptionStatus.ACTIVE, deletedAt: null },
        include: { plan: { select: { tier: true, priceCents: true, interval: true } } },
      }),
      this.prisma.subscription.count({
        where: { status: SubscriptionStatus.TRIALING, deletedAt: null },
      }),
      this.prisma.subscription.count({
        where: { status: SubscriptionStatus.PAST_DUE, deletedAt: null },
      }),
      this.prisma.subscription.count({
        where: { status: SubscriptionStatus.CANCELED, deletedAt: null },
      }),
      this.prisma.subscription.groupBy({
        by: ['planId'],
        where: { status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] }, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          status: 'SUCCEEDED',
          paidAt: { gte: new Date(Date.now() - 30 * 86_400_000) },
        },
        _sum: { amountCents: true },
        _count: { _all: true },
      }),
    ]);

    let mrrCents = 0;
    for (const s of active) {
      const monthly = s.plan.interval === 'year' ? s.plan.priceCents / 12 : s.plan.priceCents;
      mrrCents += monthly;
    }

    const planIds = byTier.map((b) => b.planId);
    const plans = await this.prisma.plan.findMany({
      where: { id: { in: planIds } },
      select: { id: true, tier: true },
    });
    const tierById = new Map(plans.map((p) => [p.id, p.tier]));
    const subsByTier: Record<string, number> = {};
    for (const r of byTier) {
      const tier = tierById.get(r.planId) ?? 'UNKNOWN';
      subsByTier[tier] = (subsByTier[tier] ?? 0) + r._count._all;
    }

    return {
      mrrCents: Math.round(mrrCents),
      arrCents: Math.round(mrrCents * 12),
      activeSubscriptions: active.length,
      trialingSubscriptions: trialing,
      pastDueSubscriptions: pastDue,
      canceledSubscriptions: canceled,
      subsByTier,
      last30dRevenueCents: last30dRevenue._sum.amountCents ?? 0,
      last30dPayments: last30dRevenue._count._all,
    };
  }

  // ---------- AUDIT LOGS ----------
  async auditLogs(query: AdminRangeQueryDto): Promise<AuditLogRowDto[]> {
    const range = this.resolveRange(query);
    const where: Prisma.AuditLogWhereInput = {
      createdAt: { gte: range.from, lt: range.to },
    };
    if (query.organizationId) where.organizationId = query.organizationId;
    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(query.take ?? 200, 1000),
    });
    return rows.map((r) => ({
      id: r.id,
      organizationId: r.organizationId,
      userId: r.userId,
      action: r.action,
      resource: r.resource,
      resourceId: r.resourceId,
      ipAddress: r.ipAddress,
      createdAt: r.createdAt,
    }));
  }

  // ---------- helpers ----------
  private resolveRange(q: AdminRangeQueryDto): { from: Date; to: Date } {
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 86_400_000);
    return { from, to };
  }
}
