'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useUpdateContent } from '@/hooks/use-content';
import type { ContentGeneration } from '@/lib/api/types';

const editSchema = z.object({
  title: z.string().max(256).optional().nullable(),
  body: z.string().max(50_000).optional().nullable(),
  hashtags: z.string().max(2_000).optional(),
});

type EditFormValues = z.infer<typeof editSchema>;

export function EditContentForm({ content }: { content: ContentGeneration }) {
  const update = useUpdateContent(content.brandId);

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      title: content.title ?? '',
      body: content.body ?? '',
      hashtags: content.hashtags.join(' '),
    },
  });

  async function onSubmit(values: EditFormValues) {
    try {
      const hashtags = (values.hashtags ?? '')
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await update.mutateAsync({
        id: content.id,
        body: {
          title: values.title ?? undefined,
          body: values.body ?? undefined,
          hashtags,
        },
      });
      toast.success('Saved');
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input id="title" {...form.register('title')} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="body">Body</Label>
        <Textarea id="body" rows={10} {...form.register('body')} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="hashtags">Hashtags (space-separated)</Label>
        <Input id="hashtags" placeholder="#launch #ai" {...form.register('hashtags')} />
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Save changes
        </Button>
      </div>
    </form>
  );
}
