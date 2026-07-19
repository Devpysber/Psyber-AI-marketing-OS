'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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

export default function AdminOrgsPage() {
  const [q, setQ] = useState('');
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'orgs', q],
    queryFn: () => adminApi.listOrgs({ q: q || undefined, take: 200 }),
  });
  const del = useMutation({
    mutationFn: (id: string) => adminApi.softDeleteOrg(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'orgs'] }),
  });
  const restore = useMutation({
    mutationFn: (id: string) => adminApi.restoreOrg(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'orgs'] }),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Organizations" description="Every tenant on the platform." />

      <div className="max-w-sm">
        <Input placeholder="Search name, slug, email…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-6">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
            </div>
          ) : !data?.length ? (
            <p className="p-6 text-sm text-muted-foreground">No organizations.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organization</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Users</TableHead>
                  <TableHead className="text-right">Brands</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <div className="font-medium">{o.name}</div>
                      <div className="text-xs text-muted-foreground">
                        /{o.slug} {o.billingEmail ? `· ${o.billingEmail}` : ''}
                      </div>
                    </TableCell>
                    <TableCell>
                      {o.planTier ? <Badge variant="secondary">{o.planTier}</Badge> : '—'}
                    </TableCell>
                    <TableCell>
                      {o.deletedAt ? (
                        <Badge variant="destructive">DELETED</Badge>
                      ) : o.subscriptionStatus ? (
                        <Badge
                          variant={
                            o.subscriptionStatus === 'ACTIVE'
                              ? 'success'
                              : o.subscriptionStatus === 'PAST_DUE'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {o.subscriptionStatus}
                        </Badge>
                      ) : (
                        <Badge variant="outline">NO SUB</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">{o.userCount}</TableCell>
                    <TableCell className="text-right">{o.brandCount}</TableCell>
                    <TableCell className="text-right">
                      {o.deletedAt ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            restore
                              .mutateAsync(o.id)
                              .then(() => toast.success('Restored'))
                              .catch((e) => toast.error((e as Error).message))
                          }
                        >
                          Restore
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            if (!confirm(`Soft-delete ${o.name}?`)) return;
                            del.mutateAsync(o.id)
                              .then(() => toast.success('Deleted'))
                              .catch((e) => toast.error((e as Error).message));
                          }}
                        >
                          Delete
                        </Button>
                      )}
                    </TableCell>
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
