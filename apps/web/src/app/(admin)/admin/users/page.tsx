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

export default function AdminUsersPage() {
  const [q, setQ] = useState('');
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'users', q],
    queryFn: () => adminApi.listUsers({ q: q || undefined, take: 200 }),
  });
  const toggleSuper = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) =>
      adminApi.updateUser(id, { isSuperAdmin: value }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'SUSPENDED' }) =>
      adminApi.updateUser(id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Cross-organization user directory." />

      <div className="max-w-sm">
        <Input placeholder="Search email, name…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-6">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
            </div>
          ) : !data?.length ? (
            <p className="p-6 text-sm text-muted-foreground">No users.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Organization</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Super</TableHead>
                  <TableHead>Last login</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="font-medium">{u.email}</div>
                      <div className="text-xs text-muted-foreground">
                        {[u.firstName, u.lastName].filter(Boolean).join(' ')}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{u.organizationName}</TableCell>
                    <TableCell>
                      <Badge variant={u.status === 'ACTIVE' ? 'success' : 'destructive'}>
                        {u.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {u.isSuperAdmin ? <Badge variant="warning">YES</Badge> : '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}
                    </TableCell>
                    <TableCell className="space-x-2 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          toggleSuper
                            .mutateAsync({ id: u.id, value: !u.isSuperAdmin })
                            .then(() => toast.success('Super admin updated'))
                            .catch((e) => toast.error((e as Error).message))
                        }
                      >
                        {u.isSuperAdmin ? 'Revoke super' : 'Grant super'}
                      </Button>
                      <Button
                        size="sm"
                        variant={u.status === 'ACTIVE' ? 'destructive' : 'outline'}
                        onClick={() =>
                          toggleStatus
                            .mutateAsync({
                              id: u.id,
                              status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                            })
                            .then(() => toast.success('User updated'))
                            .catch((e) => toast.error((e as Error).message))
                        }
                      >
                        {u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                      </Button>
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
