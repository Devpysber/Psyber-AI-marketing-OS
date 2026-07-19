'use client';

import { BarChart3, Palette, Share2, Sparkles, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/layout/page-header';
import { useActiveBrand } from '@/hooks/use-active-brand';
import { useAnalyticsSummary } from '@/hooks/use-analytics';
import { useContentList } from '@/hooks/use-content';
import { useLeads } from '@/hooks/use-leads';
import { useSocialAccounts } from '@/hooks/use-social';

export default function DashboardPage() {
  const { activeId } = useActiveBrand();
  const analytics = useAnalyticsSummary(activeId ?? undefined);
  const content = useContentList(activeId, { take: 5 });
  const leads = useLeads(activeId, { take: 5 });
  const social = useSocialAccounts(activeId);

  const stats = [
    {
      label: 'Brands',
      value: 1,
      icon: Palette,
    },
    {
      label: 'Content (recent)',
      value: content.data?.length ?? 0,
      icon: Sparkles,
    },
    {
      label: 'Social accounts',
      value: social.data?.length ?? 0,
      icon: Share2,
    },
    {
      label: 'Leads (recent)',
      value: leads.data?.length ?? 0,
      icon: Users,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="At-a-glance view of your workspace." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm text-muted-foreground">{s.label}</CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">{s.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4" /> Activity summary
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ) : analytics.isError ? (
              <p className="text-sm text-muted-foreground">No analytics yet.</p>
            ) : (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total events</span>
                  <span className="font-medium">{analytics.data?.totalEvents ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Unique users</span>
                  <span className="font-medium">{analytics.data?.uniqueUsers ?? 0}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4" /> Recent content
            </CardTitle>
          </CardHeader>
          <CardContent>
            {content.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </div>
            ) : !content.data?.length ? (
              <p className="text-sm text-muted-foreground">No content yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {content.data.slice(0, 5).map((c) => (
                  <li key={c.id} className="flex items-center justify-between">
                    <span className="truncate">{c.title ?? c.body?.slice(0, 60) ?? 'Untitled'}</span>
                    <span className="ml-2 shrink-0 text-xs text-muted-foreground">{c.channel}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
