'use client';

import { useState } from 'react';
import {
  BarChart3,
  DollarSign,
  Eye,
  Heart,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ContentPerformanceTable } from '@/components/analytics/content-performance-table';
import { KpiCard } from '@/components/analytics/kpi-card';
import { LeadsFunnelCard } from '@/components/analytics/leads-funnel';
import { PageHeader } from '@/components/layout/page-header';
import { useActiveBrand } from '@/hooks/use-active-brand';
import {
  useAnalyticsSummary,
  useAnalyticsTimeseries,
  useContentPerformance,
  useLeadsFunnel,
  useRevenue,
  useTopEvents,
} from '@/hooks/use-analytics';

const RANGES = {
  '7d': { label: 'Last 7 days', days: 7 },
  '30d': { label: 'Last 30 days', days: 30 },
  '90d': { label: 'Last 90 days', days: 90 },
};

type RangeKey = keyof typeof RANGES;

function rangeFrom(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - days * 86_400_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

function money(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export default function AnalyticsPage() {
  const { activeId } = useActiveBrand();
  const [rangeKey, setRangeKey] = useState<RangeKey>('30d');
  const range = { ...rangeFrom(RANGES[rangeKey].days), brandId: activeId ?? undefined };

  const summary = useAnalyticsSummary(range);
  const revenue = useRevenue(range);
  const leadsFunnel = useLeadsFunnel(range);
  const top = useTopEvents(range);
  const pageviewSeries = useAnalyticsTimeseries({ ...range, metric: 'reach.pageview', bucket: 'day' });
  const revenueSeries = useAnalyticsTimeseries({ ...range, metric: 'revenue.booked', bucket: 'day' });
  const contentRows = useContentPerformance(range);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Performance signals across content, reach, engagement, leads, and revenue."
        actions={
          <Select value={rangeKey} onValueChange={(v) => setRangeKey(v as RangeKey)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(RANGES).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Reach"
          value={(summary.data?.reach ?? 0).toLocaleString()}
          icon={Eye}
          loading={summary.isLoading}
          hint={`${(summary.data?.impressions ?? 0).toLocaleString()} impressions`}
        />
        <KpiCard
          label="Engagement"
          value={(summary.data?.engagement ?? 0).toLocaleString()}
          icon={Heart}
          loading={summary.isLoading}
          hint={`${((summary.data?.engagementRate ?? 0) * 100).toFixed(2)}% rate`}
        />
        <KpiCard
          label="Leads"
          value={(summary.data?.leads ?? 0).toLocaleString()}
          icon={Users}
          loading={summary.isLoading}
          hint={`${summary.data?.conversions ?? 0} conversions`}
        />
        <KpiCard
          label="Revenue"
          value={money(summary.data?.revenueCents ?? 0)}
          icon={DollarSign}
          loading={summary.isLoading}
          hint={revenue.data ? `Net ${money(revenue.data.netCents)}` : undefined}
        />
        <KpiCard
          label="Content published"
          value={(summary.data?.contentPublished ?? 0).toLocaleString()}
          icon={Sparkles}
          loading={summary.isLoading}
        />
        <KpiCard
          label="Conversion rate"
          value={`${((summary.data?.conversionRate ?? 0) * 100).toFixed(2)}%`}
          icon={Target}
          loading={summary.isLoading}
        />
        <KpiCard
          label="Avg order value"
          value={revenue.data ? money(revenue.data.averageOrderCents) : '$0.00'}
          icon={TrendingUp}
          loading={revenue.isLoading}
          hint={revenue.data ? `${revenue.data.transactions} txns` : undefined}
        />
        <KpiCard
          label="Refunds"
          value={revenue.data ? money(revenue.data.refundsCents) : '$0.00'}
          icon={BarChart3}
          loading={revenue.isLoading}
        />
      </div>

      {/* Series */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pageviews</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {pageviewSeries.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : !pageviewSeries.data?.length ? (
              <p className="text-sm text-muted-foreground">No data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pageviewSeries.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="bucket"
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickFormatter={(v: string) => new Date(v).toLocaleDateString()}
                  />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                    }}
                    labelFormatter={(v) => new Date(v as string).toLocaleString()}
                  />
                  <Line
                    type="monotone"
                    dataKey="count"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Revenue (daily)</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {revenueSeries.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : !revenueSeries.data?.length ? (
              <p className="text-sm text-muted-foreground">No revenue events yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueSeries.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="bucket"
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickFormatter={(v: string) => new Date(v).toLocaleDateString()}
                  />
                  <YAxis
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                  />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                    }}
                    formatter={(v: number) => `$${v.toLocaleString()}`}
                  />
                  <Bar dataKey="value" fill="hsl(var(--primary))" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Funnel + Top events */}
      <div className="grid gap-4 lg:grid-cols-2">
        <LeadsFunnelCard data={leadsFunnel.data} loading={leadsFunnel.isLoading} />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top events</CardTitle>
          </CardHeader>
          <CardContent>
            {top.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : !top.data?.length ? (
              <p className="text-sm text-muted-foreground">No events yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {top.data.map((t) => (
                  <li key={t.name} className="flex items-center justify-between">
                    <span className="truncate font-mono text-xs">{t.name}</span>
                    <span className="font-medium">{t.count.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ContentPerformanceTable rows={contentRows.data} loading={contentRows.isLoading} />
    </div>
  );
}
