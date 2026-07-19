'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/layout/page-header';
import { adminApi } from '@/lib/api/admin';

export default function AdminQueuesPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'queues'],
    queryFn: () => adminApi.queues(),
    refetchInterval: 5000,
  });
  const pause = useMutation({
    mutationFn: (name: string) => adminApi.pauseQueue(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'queues'] }),
  });
  const resume = useMutation({
    mutationFn: (name: string) => adminApi.resumeQueue(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'queues'] }),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Queues" description="BullMQ workers — auto-refresh every 5s." />

      <div className="grid gap-4 lg:grid-cols-2">
        {isLoading ? (
          <>
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </>
        ) : !data?.length ? (
          <p className="text-sm text-muted-foreground">No queues registered.</p>
        ) : (
          data.map((q) => (
            <Card key={q.name}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">{q.name}</CardTitle>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      pause
                        .mutateAsync(q.name)
                        .then(() => toast.success('Paused'))
                        .catch((e) => toast.error((e as Error).message))
                    }
                  >
                    <Pause className="mr-2 h-3 w-3" /> Pause
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      resume
                        .mutateAsync(q.name)
                        .then(() => toast.success('Resumed'))
                        .catch((e) => toast.error((e as Error).message))
                    }
                  >
                    <Play className="mr-2 h-3 w-3" /> Resume
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3 text-sm sm:grid-cols-6">
                <Stat label="Waiting" value={q.waiting} />
                <Stat label="Active" value={q.active} variant="warning" />
                <Stat label="Completed" value={q.completed} variant="success" />
                <Stat label="Failed" value={q.failed} variant="destructive" />
                <Stat label="Delayed" value={q.delayed} />
                <Stat label="Paused" value={q.paused} />
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  variant = 'secondary',
}: {
  label: string;
  value: number;
  variant?: 'secondary' | 'success' | 'warning' | 'destructive';
}) {
  return (
    <div className="flex flex-col gap-1">
      <Badge variant={variant} className="w-fit">
        {value}
      </Badge>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}
