'use client';

import { Facebook, Instagram, Linkedin, MessageCircle, Plus, Share2, Youtube } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/layout/page-header';
import { useActiveBrand } from '@/hooks/use-active-brand';
import { useSocialAccounts } from '@/hooks/use-social';

const ICON: Record<string, typeof Facebook> = {
  FACEBOOK: Facebook,
  INSTAGRAM: Instagram,
  LINKEDIN: Linkedin,
  YOUTUBE: Youtube,
  TIKTOK: MessageCircle,
  X: Share2,
  THREADS: Share2,
  PINTEREST: Share2,
};

const PLATFORMS = ['FACEBOOK', 'INSTAGRAM', 'LINKEDIN', 'X', 'YOUTUBE', 'TIKTOK'];

export default function SocialPage() {
  const { activeId } = useActiveBrand();
  const { data: accounts, isLoading } = useSocialAccounts(activeId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Social Accounts"
        description="Connect platforms to publish and schedule from one place."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PLATFORMS.map((p) => {
          const Icon = ICON[p] ?? Share2;
          const connected = accounts?.find((a) => a.platform === p);
          return (
            <Card key={p}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon className="h-4 w-4" />
                  {p}
                </CardTitle>
                {connected ? <Badge variant="success">Connected</Badge> : <Badge variant="secondary">Not connected</Badge>}
              </CardHeader>
              <CardContent className="space-y-3">
                {isLoading ? (
                  <Skeleton className="h-5 w-3/4" />
                ) : connected ? (
                  <div className="text-sm text-muted-foreground">@{connected.handle}</div>
                ) : (
                  <div className="text-sm text-muted-foreground">No account connected.</div>
                )}
                <Button variant={connected ? 'outline' : 'default'} className="w-full" disabled={!activeId}>
                  <Plus className="mr-2 h-4 w-4" />
                  {connected ? 'Manage' : 'Connect'}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
