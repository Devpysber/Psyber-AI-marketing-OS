import { Badge } from '@/components/ui/badge';
import type { LeadStatus } from '@/lib/api/types';

const MAP: Record<LeadStatus, { variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'default' | 'outline'; label: string }> = {
  NEW: { variant: 'default', label: 'New' },
  CONTACTED: { variant: 'secondary', label: 'Contacted' },
  QUALIFIED: { variant: 'success', label: 'Qualified' },
  PROPOSAL: { variant: 'warning', label: 'Proposal' },
  UNQUALIFIED: { variant: 'outline', label: 'Unqualified' },
  WON: { variant: 'success', label: 'Won' },
  LOST: { variant: 'destructive', label: 'Lost' },
};

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  const cfg = MAP[status];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
