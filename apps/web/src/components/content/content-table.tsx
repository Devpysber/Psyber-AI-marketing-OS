'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { ArrowUpDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useContentList } from '@/hooks/use-content';
import type {
  ContentChannel,
  ContentGeneration,
  ContentGenerationStatus,
} from '@/lib/api/types';
import { CHANNEL_OPTIONS } from './channel-options';
import { StatusBadge } from './status-badge';

const STATUSES: ContentGenerationStatus[] = [
  'READY',
  'APPROVED',
  'SCHEDULED',
  'PUBLISHED',
  'FAILED',
  'GENERATING',
  'PENDING',
  'ARCHIVED',
];

function preview(c: ContentGeneration): string {
  const raw = c.title ?? c.body ?? c.userPrompt;
  return raw.length > 80 ? `${raw.slice(0, 80)}…` : raw;
}

export function ContentTable({ brandId }: { brandId: string }) {
  const router = useRouter();
  const [channel, setChannel] = useState<ContentChannel | 'ALL'>('ALL');
  const [status, setStatus] = useState<ContentGenerationStatus | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  const { data, isLoading } = useContentList(brandId, {
    channel: channel === 'ALL' ? undefined : channel,
    status: status === 'ALL' ? undefined : status,
    take: 200,
  });

  const rows = useMemo(() => {
    const list = data ?? [];
    if (!query.trim()) return list;
    const q = query.toLowerCase();
    return list.filter(
      (c) =>
        (c.title ?? '').toLowerCase().includes(q) ||
        (c.body ?? '').toLowerCase().includes(q) ||
        c.userPrompt.toLowerCase().includes(q),
    );
  }, [data, query]);

  const columns: ColumnDef<ContentGeneration>[] = [
    {
      id: 'preview',
      header: 'Content',
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <div className="font-medium">{preview(row.original)}</div>
          {row.original.model ? (
            <div className="text-xs text-muted-foreground">{row.original.model}</div>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: 'channel',
      header: 'Channel',
      cell: ({ row }) => <span className="text-sm">{row.original.channel}</span>,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: 'scheduledAt',
      header: ({ column }) => (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 h-8 px-2"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Scheduled
          <ArrowUpDown className="ml-1 h-3 w-3" />
        </Button>
      ),
      cell: ({ row }) =>
        row.original.scheduledAt ? (
          <span className="text-sm">{new Date(row.original.scheduledAt).toLocaleString()}</span>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        ),
    },
    {
      accessorKey: 'createdAt',
      header: ({ column }) => (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 h-8 px-2"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Created
          <ArrowUpDown className="ml-1 h-3 w-3" />
        </Button>
      ),
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {new Date(row.original.createdAt).toLocaleDateString()}
        </span>
      ),
    },
  ];

  const toolbar = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Input
        placeholder="Search content…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="sm:max-w-xs"
      />
      <Select value={channel} onValueChange={(v) => setChannel(v as ContentChannel | 'ALL')}>
        <SelectTrigger className="sm:w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All channels</SelectItem>
          {CHANNEL_OPTIONS.map((c) => (
            <SelectItem key={c.value} value={c.value}>
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={status} onValueChange={(v) => setStatus(v as ContentGenerationStatus | 'ALL')}>
        <SelectTrigger className="sm:w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All statuses</SelectItem>
          {STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {s}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <DataTable
      columns={columns}
      data={rows}
      toolbar={toolbar}
      emptyState="No content matches your filters."
      onRowClick={(r) => router.push(`/content/${r.id}`)}
    />
  );
}
