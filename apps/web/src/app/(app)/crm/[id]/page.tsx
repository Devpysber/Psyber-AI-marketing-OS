'use client';

import { ArrowLeft, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LeadStatusBadge } from '@/components/crm/status-badge';
import { NotesTab } from '@/components/crm/notes-tab';
import { TasksTab } from '@/components/crm/tasks-tab';
import { StageMoveSelect } from '@/components/crm/stage-move-select';
import { PageHeader } from '@/components/layout/page-header';
import { useActiveBrand } from '@/hooks/use-active-brand';
import { useDeleteLead, useLead, usePipeline } from '@/hooks/use-crm';

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { activeId } = useActiveBrand();
  const { data: lead, isLoading } = useLead(activeId, id ?? null);
  const { data: pipeline } = usePipeline(activeId);
  const remove = useDeleteLead(activeId ?? '');

  async function handleDelete() {
    if (!confirm('Delete this lead?')) return;
    try {
      await remove.mutateAsync(id!);
      toast.success('Lead deleted');
      router.push('/crm');
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!lead || !activeId) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Lead not found.
        </CardContent>
      </Card>
    );
  }

  const name =
    [lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.email || 'Unnamed lead';

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link href="/crm">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to pipeline
        </Link>
      </Button>

      <PageHeader
        title={name}
        description={lead.company ?? lead.email ?? ''}
        actions={
          <div className="flex items-center gap-2">
            <div className="w-44">
              <StageMoveSelect
                brandId={activeId}
                leadId={lead.id}
                currentStageId={lead.pipelineStageId}
                stages={pipeline?.stages ?? []}
              />
            </div>
            <Button variant="outline" size="sm" onClick={handleDelete} disabled={remove.isPending}>
              <Trash2 className="mr-2 h-4 w-4 text-destructive" />
              Delete
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <LeadStatusBadge status={lead.status} />
        {lead.score > 0 ? <span className="text-xs text-muted-foreground">Score {lead.score}</span> : null}
        {lead.source ? <span className="text-xs text-muted-foreground">via {lead.source}</span> : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Email" value={lead.email ?? '—'} />
            <Row label="Phone" value={lead.phone ?? '—'} />
            <Row label="Company" value={lead.company ?? '—'} />
            <Row label="Job title" value={lead.jobTitle ?? '—'} />
            <Row
              label="Value"
              value={
                lead.valueCents != null
                  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
                      lead.valueCents / 100,
                    )
                  : '—'
              }
            />
            <Row label="Created" value={new Date(lead.createdAt).toLocaleString()} />
            <Row
              label="Closed"
              value={lead.closedAt ? new Date(lead.closedAt).toLocaleString() : '—'}
            />
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          <Tabs defaultValue="notes">
            <TabsList>
              <TabsTrigger value="notes">Notes</TabsTrigger>
              <TabsTrigger value="tasks">Tasks</TabsTrigger>
            </TabsList>
            <TabsContent value="notes">
              <NotesTab brandId={activeId} leadId={lead.id} />
            </TabsContent>
            <TabsContent value="tasks">
              <TasksTab brandId={activeId} leadId={lead.id} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b py-1.5 last:border-b-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate text-right">{value}</span>
    </div>
  );
}
