import { Badge } from '@/components/ui/badge';
import type { ContentGenerationStatus } from '@/lib/api/types';

const MAP: Record<ContentGenerationStatus, { variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'default' | 'outline'; label: string }> = {
  PENDING: { variant: 'secondary', label: 'Pending' },
  GENERATING: { variant: 'warning', label: 'Generating' },
  READY: { variant: 'default', label: 'Draft' },
  FAILED: { variant: 'destructive', label: 'Failed' },
  APPROVED: { variant: 'success', label: 'Approved' },
  SCHEDULED: { variant: 'success', label: 'Scheduled' },
  PUBLISHED: { variant: 'success', label: 'Published' },
  ARCHIVED: { variant: 'outline', label: 'Archived' },
};

export function StatusBadge({ status }: { status: ContentGenerationStatus }) {
  const cfg = MAP[status];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
