'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/layout/page-header';
import { adminApi, type FeatureFlag } from '@/lib/api/admin';

const schema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9._-]*$/),
  name: z.string().min(2).max(128),
  description: z.string().max(1024).optional(),
  enabledGlobally: z.coerce.boolean().default(false),
  rolloutPercentage: z.coerce.number().int().min(0).max(100).default(0),
});

type Values = z.infer<typeof schema>;

export default function AdminFlagsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'flags'],
    queryFn: () => adminApi.listFlags(),
  });
  const [open, setOpen] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { rolloutPercentage: 0 } });
  const create = useMutation({
    mutationFn: (body: Values) => adminApi.createFlag(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'flags'] }),
  });
  const update = useMutation({
    mutationFn: ({ key, body }: { key: string; body: Partial<FeatureFlag> }) =>
      adminApi.updateFlag(key, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'flags'] }),
  });
  const remove = useMutation({
    mutationFn: (key: string) => adminApi.removeFlag(key),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'flags'] }),
  });

  async function onSubmit(values: Values) {
    try {
      await create.mutateAsync(values);
      toast.success('Flag created');
      form.reset();
      setOpen(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Feature Flags"
        description="Global toggles + per-organization overrides."
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" /> New flag
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create feature flag</DialogTitle>
              </DialogHeader>
              <form className="space-y-3" onSubmit={form.handleSubmit(onSubmit)}>
                <div className="space-y-2">
                  <Label htmlFor="key">Key</Label>
                  <Input id="key" placeholder="ai.image_video" {...form.register('key')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" {...form.register('name')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea id="description" rows={3} {...form.register('description')} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="rolloutPercentage">Rollout %</Label>
                    <Input
                      id="rolloutPercentage"
                      type="number"
                      min={0}
                      max={100}
                      {...form.register('rolloutPercentage')}
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-6">
                    <input
                      id="enabledGlobally"
                      type="checkbox"
                      {...form.register('enabledGlobally')}
                    />
                    <Label htmlFor="enabledGlobally">Enabled globally</Label>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={create.isPending}>
                    Create
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground">No feature flags yet.</p>
      ) : (
        <div className="space-y-3">
          {data.map((f) => (
            <Card key={f.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <code className="font-mono text-sm">{f.key}</code>
                    {f.enabledGlobally ? <Badge variant="success">GLOBAL</Badge> : null}
                    {f.rolloutPercentage > 0 ? (
                      <Badge variant="warning">{f.rolloutPercentage}%</Badge>
                    ) : null}
                    {f.assignmentCount > 0 ? (
                      <Badge variant="secondary">{f.assignmentCount} overrides</Badge>
                    ) : null}
                  </CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">{f.name}</p>
                  {f.description ? (
                    <p className="mt-1 text-xs text-muted-foreground">{f.description}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      update
                        .mutateAsync({
                          key: f.key,
                          body: { enabledGlobally: !f.enabledGlobally },
                        })
                        .then(() => toast.success('Flag updated'))
                        .catch((e) => toast.error((e as Error).message))
                    }
                  >
                    {f.enabledGlobally ? 'Disable globally' : 'Enable globally'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (!confirm(`Delete flag ${f.key}?`)) return;
                      remove
                        .mutateAsync(f.key)
                        .then(() => toast.success('Deleted'))
                        .catch((e) => toast.error((e as Error).message));
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3">
                  <Label htmlFor={`r-${f.key}`} className="text-xs text-muted-foreground">
                    Rollout %
                  </Label>
                  <Input
                    id={`r-${f.key}`}
                    type="number"
                    min={0}
                    max={100}
                    defaultValue={f.rolloutPercentage}
                    className="h-8 w-24"
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (val === f.rolloutPercentage) return;
                      update
                        .mutateAsync({ key: f.key, body: { rolloutPercentage: val } })
                        .then(() => toast.success('Rollout updated'))
                        .catch((err) => toast.error((err as Error).message));
                    }}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
