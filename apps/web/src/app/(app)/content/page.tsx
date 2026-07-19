'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { PageHeader } from '@/components/layout/page-header';
import { ContentTable } from '@/components/content/content-table';
import { GenerateContentForm } from '@/components/content/generate-content-form';
import { useActiveBrand } from '@/hooks/use-active-brand';

export default function ContentStudioPage() {
  const { activeId } = useActiveBrand();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content Studio"
        description="Generate, review, approve, and schedule brand content."
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button disabled={!activeId}>
                <Plus className="mr-2 h-4 w-4" /> New content
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Wand2 className="h-4 w-4" /> Generate content
                </DialogTitle>
                <DialogDescription>
                  Compose using brand context + your prompt. A new draft will be created.
                </DialogDescription>
              </DialogHeader>
              {activeId ? (
                <GenerateContentForm
                  brandId={activeId}
                  onCreated={(id) => {
                    setOpen(false);
                    router.push(`/content/${id}`);
                  }}
                />
              ) : null}
            </DialogContent>
          </Dialog>
        }
      />

      {!activeId ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Select a brand</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Pick a brand from the switcher above to view and generate content.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ContentTable brandId={activeId} />
      )}
    </div>
  );
}
