'use client';

import { CheckCircle2, Loader2, RotateCcw, Trash2, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  useApproveContent,
  useDeleteContent,
  useUnapproveContent,
  useUnscheduleContent,
} from '@/hooks/use-content';
import type { ContentGeneration } from '@/lib/api/types';
import { ScheduleDialog } from './schedule-dialog';

export function ContentActionButtons({
  content,
  redirectOnDelete,
}: {
  content: ContentGeneration;
  redirectOnDelete?: boolean;
}) {
  const router = useRouter();
  const approve = useApproveContent(content.brandId);
  const unapprove = useUnapproveContent(content.brandId);
  const unschedule = useUnscheduleContent(content.brandId);
  const remove = useDeleteContent(content.brandId);

  async function handleApprove() {
    try {
      await approve.mutateAsync(content.id);
      toast.success('Approved');
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function handleUnapprove() {
    try {
      await unapprove.mutateAsync(content.id);
      toast.success('Approval revoked');
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function handleUnschedule() {
    try {
      await unschedule.mutateAsync(content.id);
      toast.success('Unscheduled');
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function handleDelete() {
    if (!confirm('Delete this draft?')) return;
    try {
      await remove.mutateAsync(content.id);
      toast.success('Deleted');
      if (redirectOnDelete) router.push('/content');
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const canApprove = content.status === 'READY';
  const canUnapprove = content.status === 'APPROVED';
  const canSchedule = content.status === 'APPROVED' || content.status === 'READY';
  const canUnschedule = content.status === 'SCHEDULED';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canApprove ? (
        <Button size="sm" onClick={handleApprove} disabled={approve.isPending}>
          {approve.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="mr-2 h-4 w-4" />
          )}
          Approve
        </Button>
      ) : null}
      {canUnapprove ? (
        <Button size="sm" variant="outline" onClick={handleUnapprove} disabled={unapprove.isPending}>
          <RotateCcw className="mr-2 h-4 w-4" />
          Revoke approval
        </Button>
      ) : null}
      {canSchedule ? <ScheduleDialog contentId={content.id} brandId={content.brandId} /> : null}
      {canUnschedule ? (
        <Button size="sm" variant="outline" onClick={handleUnschedule} disabled={unschedule.isPending}>
          <XCircle className="mr-2 h-4 w-4" />
          Unschedule
        </Button>
      ) : null}
      <Button size="sm" variant="ghost" onClick={handleDelete} disabled={remove.isPending}>
        <Trash2 className="mr-2 h-4 w-4 text-destructive" />
        Delete
      </Button>
    </div>
  );
}
