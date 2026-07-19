'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader } from '@/components/layout/page-header';
import { adminApi } from '@/lib/api/admin';

function money(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export default function AdminAiUsagePage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'ai-usage'],
    queryFn: () => adminApi.aiUsage(),
  });

  const totals = (data ?? []).reduce(
    (acc, r) => {
      acc.generations += r.generations;
      acc.tokensInput += r.tokensInput;
      acc.tokensOutput += r.tokensOutput;
      acc.costCents += r.costCents;
      return acc;
    },
    { generations: 0, tokensInput: 0, tokensOutput: 0, costCents: 0 },
  );

  return (
    <div className="space-y-6">
      <PageHeader title="AI Usage" description="Cross-org generations + token + cost rollup (30d)." />

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-muted-foreground">Generations</div>
            <div className="text-2xl font-semibold">{totals.generations.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-muted-foreground">Tokens in</div>
            <div className="text-2xl font-semibold">{totals.tokensInput.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-muted-foreground">Tokens out</div>
            <div className="text-2xl font-semibold">{totals.tokensOutput.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="text-xs text-muted-foreground">Cost</div>
            <div className="text-2xl font-semibold">{money(totals.costCents)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <Skeleton className="m-6 h-32" />
          ) : !data?.length ? (
            <p className="p-6 text-sm text-muted-foreground">No AI usage in this window.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organization</TableHead>
                  <TableHead className="text-right">Generations</TableHead>
                  <TableHead className="text-right">Tokens in</TableHead>
                  <TableHead className="text-right">Tokens out</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((r) => (
                  <TableRow key={r.organizationId}>
                    <TableCell className="font-medium">{r.organizationName}</TableCell>
                    <TableCell className="text-right">{r.generations.toLocaleString()}</TableCell>
                    <TableCell className="text-right">{r.tokensInput.toLocaleString()}</TableCell>
                    <TableCell className="text-right">{r.tokensOutput.toLocaleString()}</TableCell>
                    <TableCell className="text-right">{money(r.costCents)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
