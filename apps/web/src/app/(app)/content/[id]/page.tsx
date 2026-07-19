'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ContentActionButtons } from '@/components/content/action-buttons';
import { EditContentForm } from '@/components/content/edit-content-form';
import { StatusBadge } from '@/components/content/status-badge';
import { PageHeader } from '@/components/layout/page-header';
import { useActiveBrand } from '@/hooks/use-active-brand';
import { useContent } from '@/hooks/use-content';

export default function ContentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { activeId } = useActiveBrand();
  const { data: content, isLoading } = useContent(activeId, id ?? null);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!content) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Content not found.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link href="/content">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Studio
        </Link>
      </Button>

      <PageHeader
        title={content.title ?? 'Untitled draft'}
        description={`Created ${new Date(content.createdAt).toLocaleString()}`}
        actions={<ContentActionButtons content={content} redirectOnDelete />}
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={content.status} />
        <Badge variant="outline">{content.channel}</Badge>
        {content.provider ? <Badge variant="secondary">{content.provider}</Badge> : null}
        {content.model ? <span className="text-xs text-muted-foreground">{content.model}</span> : null}
        {content.scheduledAt ? (
          <span className="text-xs text-muted-foreground">
            Scheduled: {new Date(content.scheduledAt).toLocaleString()}
          </span>
        ) : null}
      </div>

      <Tabs defaultValue="edit">
        <TabsList>
          <TabsTrigger value="edit">Edit</TabsTrigger>
          <TabsTrigger value="prompt">Prompt</TabsTrigger>
          <TabsTrigger value="meta">Meta</TabsTrigger>
        </TabsList>

        <TabsContent value="edit">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Draft</CardTitle>
            </CardHeader>
            <CardContent>
              <EditContentForm content={content} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="prompt">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">User prompt</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="whitespace-pre-wrap rounded-md bg-muted p-4 text-sm">
                {content.userPrompt}
              </pre>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="meta">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Metadata</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label="Tokens in" value={content.tokensInput ?? '—'} />
              <Row label="Tokens out" value={content.tokensOutput ?? '—'} />
              <Row label="Duration (ms)" value={content.durationMs ?? '—'} />
              <Row label="Approved at" value={content.approvedAt ?? '—'} />
              <Row label="Scheduled at" value={content.scheduledAt ?? '—'} />
              <Row label="Published at" value={content.publishedAt ?? '—'} />
              {content.errorMessage ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-destructive">
                  {content.errorMessage}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between border-b py-1.5 last:border-b-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-xs">{String(value)}</span>
    </div>
  );
}
