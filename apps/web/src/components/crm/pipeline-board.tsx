'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useLeads, usePipeline } from '@/hooks/use-crm';
import type { Lead, PipelineStage } from '@/lib/api/types';
import { LeadStatusBadge } from './status-badge';
import { StageMoveSelect } from './stage-move-select';

function leadName(l: Lead): string {
  return [l.firstName, l.lastName].filter(Boolean).join(' ') || l.email || 'Unnamed lead';
}

function money(cents: number | null): string | null {
  if (cents == null) return null;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function PipelineBoard({ brandId }: { brandId: string }) {
  const router = useRouter();
  const { data: pipeline, isLoading: pLoading } = usePipeline(brandId);
  const { data: leads, isLoading: lLoading } = useLeads(brandId, { take: 500 });

  const byStage = useMemo(() => {
    const map = new Map<string, Lead[]>();
    for (const stage of pipeline?.stages ?? []) map.set(stage.id, []);
    for (const l of leads ?? []) {
      if (!l.pipelineStageId) continue;
      const list = map.get(l.pipelineStageId);
      if (list) list.push(l);
    }
    return map;
  }, [pipeline, leads]);

  if (pLoading || lLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-72 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-3 overflow-x-auto sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {(pipeline?.stages ?? []).map((stage) => (
        <StageColumn
          key={stage.id}
          stage={stage}
          leads={byStage.get(stage.id) ?? []}
          brandId={brandId}
          allStages={pipeline?.stages ?? []}
          onOpenLead={(id) => router.push(`/crm/${id}`)}
        />
      ))}
    </div>
  );
}

function StageColumn({
  stage,
  leads,
  brandId,
  allStages,
  onOpenLead,
}: {
  stage: PipelineStage;
  leads: Lead[];
  brandId: string;
  allStages: PipelineStage[];
  onOpenLead: (id: string) => void;
}) {
  const total = leads.reduce((sum, l) => sum + (l.valueCents ?? 0), 0);
  return (
    <div className="flex min-w-[260px] flex-col">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-sm font-semibold">{stage.name}</div>
        <div className="text-xs text-muted-foreground">
          {leads.length}{total > 0 ? ` • ${money(total)}` : ''}
        </div>
      </div>
      <div className="flex flex-col gap-2 rounded-lg bg-muted/40 p-2">
        {leads.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">No leads</p>
        ) : (
          leads.map((l) => (
            <Card
              key={l.id}
              className="cursor-pointer p-3 transition-shadow hover:shadow-md"
              onClick={() => onOpenLead(l.id)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{leadName(l)}</div>
                  {l.company ? (
                    <div className="truncate text-xs text-muted-foreground">{l.company}</div>
                  ) : null}
                </div>
                <LeadStatusBadge status={l.status} />
              </div>
              {l.valueCents != null ? (
                <div className="mt-2 text-xs font-medium">{money(l.valueCents)}</div>
              ) : null}
              <div
                className="mt-3"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <StageMoveSelect
                  brandId={brandId}
                  leadId={l.id}
                  currentStageId={l.pipelineStageId}
                  stages={allStages}
                />
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
