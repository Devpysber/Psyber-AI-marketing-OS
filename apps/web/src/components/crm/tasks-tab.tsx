'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Circle, Loader2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  useAddTask,
  useDeleteTask,
  useTasks,
  useUpdateTask,
} from '@/hooks/use-crm';
import type { LeadTask, LeadTaskStatus } from '@/lib/api/types';

const schema = z.object({
  title: z.string().min(2).max(256),
  description: z.string().max(10_000).optional(),
  dueAt: z.string().optional(),
});

type Values = z.infer<typeof schema>;

const STATUS_VARIANT: Record<LeadTaskStatus, 'success' | 'warning' | 'secondary' | 'outline'> = {
  OPEN: 'secondary',
  IN_PROGRESS: 'warning',
  DONE: 'success',
  CANCELED: 'outline',
};

export function TasksTab({ brandId, leadId }: { brandId: string; leadId: string }) {
  const { data: tasks, isLoading } = useTasks(brandId, leadId);
  const add = useAddTask(brandId, leadId);
  const update = useUpdateTask(brandId, leadId);
  const remove = useDeleteTask(brandId, leadId);
  const [showForm, setShowForm] = useState(false);

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: {} });

  async function onSubmit(values: Values) {
    try {
      await add.mutateAsync({
        title: values.title,
        description: values.description || undefined,
        dueAt: values.dueAt ? new Date(values.dueAt).toISOString() : undefined,
      });
      form.reset();
      setShowForm(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function toggleDone(task: LeadTask) {
    try {
      await update.mutateAsync({
        taskId: task.id,
        body: { status: task.status === 'DONE' ? 'OPEN' : 'DONE' },
      });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete task?')) return;
    try {
      await remove.mutateAsync(id);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" variant={showForm ? 'ghost' : 'default'} onClick={() => setShowForm((v) => !v)}>
          <Plus className="mr-2 h-4 w-4" /> {showForm ? 'Close' : 'New task'}
        </Button>
      </div>

      {showForm ? (
        <Card>
          <CardContent className="py-4">
            <form className="space-y-3" onSubmit={form.handleSubmit(onSubmit)}>
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input id="title" {...form.register('title')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" rows={3} {...form.register('description')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dueAt">Due</Label>
                <Input id="dueAt" type="datetime-local" {...form.register('dueAt')} />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={add.isPending}>
                  {add.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Save task
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : !tasks?.length ? (
        <p className="text-sm text-muted-foreground">No tasks yet.</p>
      ) : (
        <div className="space-y-2">
          {tasks.map((t) => (
            <Card key={t.id}>
              <CardContent className="flex items-center justify-between gap-3 py-3">
                <button
                  className="shrink-0"
                  type="button"
                  onClick={() => toggleDone(t)}
                  aria-label={t.status === 'DONE' ? 'Reopen task' : 'Mark done'}
                >
                  {t.status === 'DONE' ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <Circle className="h-5 w-5 text-muted-foreground" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`truncate text-sm font-medium ${
                        t.status === 'DONE' ? 'line-through text-muted-foreground' : ''
                      }`}
                    >
                      {t.title}
                    </span>
                    <Badge variant={STATUS_VARIANT[t.status]}>{t.status}</Badge>
                  </div>
                  {t.dueAt ? (
                    <div className="text-xs text-muted-foreground">
                      Due {new Date(t.dueAt).toLocaleString()}
                    </div>
                  ) : null}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="shrink-0"
                  onClick={() => handleDelete(t.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
