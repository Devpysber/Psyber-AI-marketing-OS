'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { ContentPerformanceRow } from '@/lib/api/analytics';

export function ContentPerformanceTable({
  rows,
  loading,
}: {
  rows?: ContentPerformanceRow[];
  loading?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Content performance</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="p-6 space-y-2">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
          </div>
        ) : !rows?.length ? (
          <p className="p-6 text-sm text-muted-foreground">No content performance yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Content</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead className="text-right">Impressions</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-right">Engagement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const engagement = r.clicks + r.likes + r.comments + r.shares;
                return (
                  <TableRow key={r.entityId}>
                    <TableCell className="max-w-xs truncate font-medium">
                      {r.title ?? r.entityId}
                    </TableCell>
                    <TableCell className="text-xs">{r.channel ?? '—'}</TableCell>
                    <TableCell className="text-right">{r.impressions.toLocaleString()}</TableCell>
                    <TableCell className="text-right">{r.clicks.toLocaleString()}</TableCell>
                    <TableCell className="text-right">{(r.ctr * 100).toFixed(2)}%</TableCell>
                    <TableCell className="text-right">{engagement.toLocaleString()}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
