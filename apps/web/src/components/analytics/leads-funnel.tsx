'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { LeadsFunnel } from '@/lib/api/analytics';

export function LeadsFunnelCard({ data, loading }: { data?: LeadsFunnel; loading?: boolean }) {
  if (loading) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (!data) return null;

  const max = Math.max(data.captured, data.qualified, data.converted, 1);
  const rows = [
    { label: 'Captured', value: data.captured, color: 'bg-primary' },
    { label: 'Qualified', value: data.qualified, color: 'bg-emerald-500' },
    { label: 'Converted', value: data.converted, color: 'bg-amber-500' },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Leads funnel</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.map((r) => (
          <div key={r.label} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span>{r.label}</span>
              <span className="font-medium">{r.value.toLocaleString()}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded bg-muted">
              <div
                className={`h-full ${r.color}`}
                style={{ width: `${(r.value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2 border-t pt-3 text-xs text-muted-foreground">
          <div>
            Captured → Qualified
            <span className="ml-2 font-medium text-foreground">
              {(data.captureToQualified * 100).toFixed(1)}%
            </span>
          </div>
          <div>
            Qualified → Converted
            <span className="ml-2 font-medium text-foreground">
              {(data.qualifiedToConverted * 100).toFixed(1)}%
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
