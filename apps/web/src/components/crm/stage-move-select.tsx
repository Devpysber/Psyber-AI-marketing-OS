'use client';

import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useMoveStage } from '@/hooks/use-crm';
import type { PipelineStage } from '@/lib/api/types';

export function StageMoveSelect({
  brandId,
  leadId,
  currentStageId,
  stages,
}: {
  brandId: string;
  leadId: string;
  currentStageId: string | null;
  stages: PipelineStage[];
}) {
  const move = useMoveStage(brandId);

  async function handleChange(stageId: string) {
    if (stageId === currentStageId) return;
    try {
      await move.mutateAsync({ id: leadId, body: { pipelineStageId: stageId } });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <Select value={currentStageId ?? undefined} onValueChange={handleChange} disabled={move.isPending}>
      <SelectTrigger className="h-8 text-xs">
        <SelectValue placeholder="Move…" />
      </SelectTrigger>
      <SelectContent>
        {stages.map((s) => (
          <SelectItem key={s.id} value={s.id}>
            {s.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
