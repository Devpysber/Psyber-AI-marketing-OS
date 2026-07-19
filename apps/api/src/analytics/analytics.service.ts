import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { classifyEventType, EVENT_NAMES, EVENT_TYPES } from './event-taxonomy';
import type { TrackBatchDto, TrackEventDto } from './dto/track-event.dto';
import type { RangeQueryDto, TimeseriesQueryDto } from './dto/query.dto';
import type {
  AnalyticsKpiDto,
  ContentPerformanceRowDto,
  LeadsFunnelDto,
  RevenueDto,
  TimeseriesPointDto,
  TopEventDto,
} from './dto/response.dto';

const ENGAGEMENT_NAMES = [
  EVENT_NAMES.CLICK,
  EVENT_NAMES.LIKE,
  EVENT_NAMES.COMMENT,
  EVENT_NAMES.SHARE,
];
const REACH_NAMES = [EVENT_NAMES.IMPRESSION, EVENT_NAMES.POST_IMPRESSION, EVENT_NAMES.PAGEVIEW];

interface Range {
  from: Date;
  to: Date;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- INGEST ----------
  async track(dto: TrackEventDto, actor: AuthenticatedUser): Promise<{ id: string }> {
    if (dto.brandId) await this.assertBrand(dto.brandId, actor.organizationId);
    const occurredAt = dto.occurredAt ? new Date(dto.occurredAt) : new Date();
    const row = await this.prisma.analyticsEvent.create({
      data: {
        organizationId: actor.organizationId,
        brandId: dto.brandId,
        eventName: dto.eventName,
        eventType: classifyEventType(dto.eventName, dto.eventType),
        entityType: dto.entityType,
        entityId: dto.entityId,
        userId: actor.id,
        sessionId: dto.sessionId,
        value: dto.value != null ? new Prisma.Decimal(dto.value) : null,
        currency: dto.currency,
        properties: (dto.properties ?? {}) as Prisma.InputJsonValue,
        occurredAt,
      },
      select: { id: true },
    });
    return row;
  }

  async trackBatch(dto: TrackBatchDto, actor: AuthenticatedUser): Promise<{ inserted: number }> {
    if (!Array.isArray(dto.events) || dto.events.length === 0) return { inserted: 0 };
    if (dto.events.length > 500) {
      throw new NotFoundException('batch size must be <= 500');
    }
    const data = dto.events.map((e) => ({
      organizationId: actor.organizationId,
      brandId: e.brandId,
      eventName: e.eventName,
      eventType: classifyEventType(e.eventName, e.eventType),
      entityType: e.entityType,
      entityId: e.entityId,
      userId: actor.id,
      sessionId: e.sessionId,
      value: e.value != null ? new Prisma.Decimal(e.value) : null,
      currency: e.currency,
      properties: (e.properties ?? {}) as Prisma.InputJsonValue,
      occurredAt: e.occurredAt ? new Date(e.occurredAt) : new Date(),
    }));
    const res = await this.prisma.analyticsEvent.createMany({ data, skipDuplicates: false });
    return { inserted: res.count };
  }

  // ---------- KPIs ----------
  async summary(query: RangeQueryDto, actor: AuthenticatedUser): Promise<AnalyticsKpiDto> {
    const range = this.resolveRange(query);
    if (query.brandId) await this.assertBrand(query.brandId, actor.organizationId);

    const where = this.baseWhere(actor.organizationId, query.brandId, range);
    const [
      reachAgg,
      engagementCount,
      leadsCount,
      conversions,
      revenueAgg,
      contentPublished,
    ] = await Promise.all([
      this.prisma.analyticsEvent.aggregate({
        where: { ...where, eventName: { in: REACH_NAMES } },
        _count: { _all: true },
      }),
      this.prisma.analyticsEvent.count({
        where: { ...where, eventName: { in: ENGAGEMENT_NAMES } },
      }),
      this.prisma.analyticsEvent.count({
        where: { ...where, eventName: EVENT_NAMES.LEAD_CAPTURED },
      }),
      this.prisma.analyticsEvent.count({
        where: { ...where, eventName: EVENT_NAMES.CONVERSION },
      }),
      this.prisma.analyticsEvent.aggregate({
        where: { ...where, eventName: EVENT_NAMES.REVENUE_BOOKED },
        _sum: { value: true },
      }),
      this.prisma.analyticsEvent.count({
        where: { ...where, eventName: EVENT_NAMES.CONTENT_PUBLISHED },
      }),
    ]);

    const impressions = await this.prisma.analyticsEvent.count({
      where: {
        ...where,
        eventName: { in: [EVENT_NAMES.IMPRESSION, EVENT_NAMES.POST_IMPRESSION] },
      },
    });
    const reach = reachAgg._count._all;
    const revenueCents = Math.round(Number(revenueAgg._sum.value ?? 0) * 100);

    return {
      reach,
      impressions,
      engagement: engagementCount,
      engagementRate: impressions > 0 ? +(engagementCount / impressions).toFixed(4) : 0,
      leads: leadsCount,
      conversions,
      conversionRate: leadsCount > 0 ? +(conversions / leadsCount).toFixed(4) : 0,
      revenueCents,
      contentPublished,
    };
  }

  async topEvents(query: RangeQueryDto, actor: AuthenticatedUser): Promise<TopEventDto[]> {
    const range = this.resolveRange(query);
    if (query.brandId) await this.assertBrand(query.brandId, actor.organizationId);
    const rows = await this.prisma.analyticsEvent.groupBy({
      by: ['eventName'],
      where: this.baseWhere(actor.organizationId, query.brandId, range),
      _count: { _all: true },
      orderBy: { _count: { eventName: 'desc' } },
      take: 10,
    });
    return rows.map((r) => ({ name: r.eventName, count: r._count._all }));
  }

  // ---------- TIMESERIES ----------
  async timeseries(query: TimeseriesQueryDto, actor: AuthenticatedUser): Promise<TimeseriesPointDto[]> {
    const range = this.resolveRange(query);
    if (query.brandId) await this.assertBrand(query.brandId, actor.organizationId);
    const bucket = query.bucket ?? 'day';
    const trunc = bucket === 'hour' ? 'hour' : bucket === 'week' ? 'week' : 'day';

    const rows = await this.prisma.$queryRaw<
      Array<{ bucket: Date; count: bigint; value: Prisma.Decimal | null }>
    >`
      SELECT
        date_trunc(${trunc}, occurred_at) AS bucket,
        COUNT(*) AS count,
        COALESCE(SUM(value), 0) AS value
      FROM analytics_events
      WHERE organization_id = ${actor.organizationId}::uuid
        AND occurred_at >= ${range.from}
        AND occurred_at <  ${range.to}
        AND event_name = ${query.metric}
        ${query.brandId ? Prisma.sql`AND brand_id = ${query.brandId}::uuid` : Prisma.empty}
      GROUP BY 1
      ORDER BY 1 ASC
    `;
    return rows.map((r) => ({
      bucket: r.bucket.toISOString(),
      count: Number(r.count),
      value: Number(r.value ?? 0),
    }));
  }

  // ---------- CONTENT PERFORMANCE ----------
  async contentPerformance(
    query: RangeQueryDto,
    actor: AuthenticatedUser,
  ): Promise<ContentPerformanceRowDto[]> {
    const range = this.resolveRange(query);
    if (query.brandId) await this.assertBrand(query.brandId, actor.organizationId);

    const where: Prisma.AnalyticsEventWhereInput = {
      ...this.baseWhere(actor.organizationId, query.brandId, range),
      entityType: 'content_generation',
      entityId: { not: null },
    };

    const grouped = await this.prisma.analyticsEvent.groupBy({
      by: ['entityId', 'eventName'],
      where,
      _count: { _all: true },
    });

    const buckets = new Map<string, ContentPerformanceRowDto>();
    for (const row of grouped) {
      if (!row.entityId) continue;
      const entry =
        buckets.get(row.entityId) ??
        ({
          entityId: row.entityId,
          title: null,
          channel: null,
          impressions: 0,
          clicks: 0,
          likes: 0,
          comments: 0,
          shares: 0,
          ctr: 0,
        } satisfies ContentPerformanceRowDto);

      const count = row._count._all;
      if (row.eventName === EVENT_NAMES.IMPRESSION || row.eventName === EVENT_NAMES.POST_IMPRESSION) {
        entry.impressions += count;
      } else if (row.eventName === EVENT_NAMES.CLICK) entry.clicks += count;
      else if (row.eventName === EVENT_NAMES.LIKE) entry.likes += count;
      else if (row.eventName === EVENT_NAMES.COMMENT) entry.comments += count;
      else if (row.eventName === EVENT_NAMES.SHARE) entry.shares += count;
      buckets.set(row.entityId, entry);
    }

    const ids = [...buckets.keys()];
    if (ids.length === 0) return [];

    const contents = await this.prisma.contentGeneration.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true, channel: true, body: true },
    });
    const byId = new Map(contents.map((c) => [c.id, c]));

    return [...buckets.values()]
      .map((r) => {
        const meta = byId.get(r.entityId);
        const title = meta?.title ?? meta?.body?.slice(0, 80) ?? null;
        const channel = meta?.channel ?? null;
        const ctr = r.impressions > 0 ? +(r.clicks / r.impressions).toFixed(4) : 0;
        return { ...r, title, channel, ctr };
      })
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 50);
  }

  // ---------- LEADS FUNNEL ----------
  async leadsFunnel(query: RangeQueryDto, actor: AuthenticatedUser): Promise<LeadsFunnelDto> {
    const range = this.resolveRange(query);
    if (query.brandId) await this.assertBrand(query.brandId, actor.organizationId);
    const where = this.baseWhere(actor.organizationId, query.brandId, range);
    const [captured, qualified, converted] = await Promise.all([
      this.prisma.analyticsEvent.count({ where: { ...where, eventName: EVENT_NAMES.LEAD_CAPTURED } }),
      this.prisma.analyticsEvent.count({ where: { ...where, eventName: EVENT_NAMES.LEAD_QUALIFIED } }),
      this.prisma.analyticsEvent.count({ where: { ...where, eventName: EVENT_NAMES.CONVERSION } }),
    ]);
    return {
      captured,
      qualified,
      converted,
      captureToQualified: captured > 0 ? +(qualified / captured).toFixed(4) : 0,
      qualifiedToConverted: qualified > 0 ? +(converted / qualified).toFixed(4) : 0,
    };
  }

  // ---------- REVENUE ----------
  async revenue(query: RangeQueryDto, actor: AuthenticatedUser): Promise<RevenueDto> {
    const range = this.resolveRange(query);
    if (query.brandId) await this.assertBrand(query.brandId, actor.organizationId);
    const where = this.baseWhere(actor.organizationId, query.brandId, range);

    const [gross, refunds, txCount] = await Promise.all([
      this.prisma.analyticsEvent.aggregate({
        where: { ...where, eventName: EVENT_NAMES.REVENUE_BOOKED },
        _sum: { value: true },
        _count: { _all: true },
      }),
      this.prisma.analyticsEvent.aggregate({
        where: { ...where, eventName: EVENT_NAMES.REFUND },
        _sum: { value: true },
      }),
      this.prisma.analyticsEvent.count({
        where: { ...where, eventName: EVENT_NAMES.REVENUE_BOOKED, value: { not: null } },
      }),
    ]);

    const grossCents = Math.round(Number(gross._sum.value ?? 0) * 100);
    const refundsCents = Math.round(Number(refunds._sum.value ?? 0) * 100);
    const transactions = txCount;
    return {
      grossCents,
      refundsCents,
      netCents: grossCents - refundsCents,
      transactions,
      averageOrderCents: transactions > 0 ? Math.round(grossCents / transactions) : 0,
    };
  }

  // ---------- DAILY ROLLUP (optional cron entrypoint) ----------
  async rollupDay(date: Date): Promise<{ updated: number }> {
    const day = new Date(date);
    day.setUTCHours(0, 0, 0, 0);
    const next = new Date(day);
    next.setUTCDate(next.getUTCDate() + 1);

    const rows = await this.prisma.$queryRaw<
      Array<{
        organization_id: string;
        brand_id: string | null;
        metric: string;
        count: bigint;
        unique_users: bigint;
        total_value: Prisma.Decimal | null;
      }>
    >`
      SELECT
        organization_id,
        brand_id,
        event_name AS metric,
        COUNT(*) AS count,
        COUNT(DISTINCT user_id) AS unique_users,
        COALESCE(SUM(value), 0) AS total_value
      FROM analytics_events
      WHERE occurred_at >= ${day} AND occurred_at < ${next}
      GROUP BY 1, 2, 3
    `;

    if (rows.length === 0) return { updated: 0 };

    await this.prisma.$transaction(
      rows.map((r) =>
        this.prisma.dailyMetric.upsert({
          where: {
            organizationId_brandId_bucketDate_metric: {
              organizationId: r.organization_id,
              brandId: r.brand_id,
              bucketDate: day,
              metric: r.metric,
            },
          },
          create: {
            organizationId: r.organization_id,
            brandId: r.brand_id,
            bucketDate: day,
            metric: r.metric,
            count: Number(r.count),
            uniqueUsers: Number(r.unique_users),
            totalValue: r.total_value ?? new Prisma.Decimal(0),
          },
          update: {
            count: Number(r.count),
            uniqueUsers: Number(r.unique_users),
            totalValue: r.total_value ?? new Prisma.Decimal(0),
            computedAt: new Date(),
          },
        }),
      ),
    );
    return { updated: rows.length };
  }

  // ---------- helpers ----------
  private async assertBrand(brandId: string, organizationId: string): Promise<void> {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!brand) throw new NotFoundException('brand not found');
  }

  private resolveRange(q: RangeQueryDto): Range {
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 24 * 60 * 60_000);
    if (from > to) throw new NotFoundException('from must precede to');
    return { from, to };
  }

  private baseWhere(
    organizationId: string,
    brandId: string | undefined,
    range: Range,
  ): Prisma.AnalyticsEventWhereInput {
    return {
      organizationId,
      brandId: brandId,
      occurredAt: { gte: range.from, lt: range.to },
    };
  }
}

// silence unused-type-import warning
void EVENT_TYPES;
