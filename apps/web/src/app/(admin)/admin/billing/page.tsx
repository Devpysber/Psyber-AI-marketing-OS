'use client';

import { useQuery } from '@tanstack/react-query';
import { CreditCard, DollarSign, TrendingUp, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { KpiCard } from '@/components/analytics/kpi-card';
import { PageHeader } from '@/components/layout/page-header';
import { adminApi } from '@/lib/api/admin';

function money(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export default function AdminBillingPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'billing'],
    queryFn: () => adminApi.billingOverview(),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Billing" description="Platform-wide subscription + revenue health." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="MRR"
          value={data ? money(data.mrrCents) : '$0.00'}
          icon={DollarSign}
          loading={isLoading}
          hint={data ? `ARR ${money(data.arrCents)}` : undefined}
        />
        <KpiCard
          label="Active subs"
          value={data?.activeSubscriptions ?? 0}
          icon={Users}
          loading={isLoading}
          hint={data ? `${data.trialingSubscriptions} trialing` : undefined}
        />
        <KpiCard
          label="Past due"
          value={data?.pastDueSubscriptions ?? 0}
          icon={TrendingUp}
          loading={isLoading}
          hint={data ? `${data.canceledSubscriptions} canceled` : undefined}
        />
        <KpiCard
          label="Revenue (30d)"
          value={data ? money(data.last30dRevenueCents) : '$0.00'}
          icon={CreditCard}
          loading={isLoading}
          hint={data ? `${data.last30dPayments} payments` : undefined}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Subscriptions by tier</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-24" />
          ) : !data ? null : (
            <ul className="space-y-2 text-sm">
              {Object.entries(data.subsByTier).map(([tier, count]) => (
                <li key={tier} className="flex items-center justify-between">
                  <span>{tier}</span>
                  <span className="font-medium">{count}</span>
                </li>
              ))}
              {Object.keys(data.subsByTier).length === 0 ? (
                <p className="text-sm text-muted-foreground">No active subscriptions.</p>
              ) : null}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
