'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Sparkles } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useGenerateContent } from '@/hooks/use-content';
import type { AiProviderKey, ContentChannel } from '@/lib/api/types';
import { CHANNEL_OPTIONS, PROVIDER_OPTIONS } from './channel-options';

const generateSchema = z.object({
  channel: z.enum([
    'FACEBOOK_POST',
    'INSTAGRAM_POST',
    'LINKEDIN_POST',
    'BLOG',
    'AD_COPY',
    'EMAIL',
    'WHATSAPP_CAMPAIGN',
  ]),
  provider: z.enum(['OPENAI', 'ANTHROPIC', 'GOOGLE']),
  model: z.string().min(2).max(128),
  userPrompt: z.string().min(3, 'Prompt too short').max(8000),
  temperature: z.coerce.number().min(0).max(2).optional(),
});

export type GenerateFormValues = z.infer<typeof generateSchema>;

export function GenerateContentForm({
  brandId,
  onCreated,
}: {
  brandId: string;
  onCreated?: (id: string) => void;
}) {
  const generate = useGenerateContent(brandId);

  const form = useForm<GenerateFormValues>({
    resolver: zodResolver(generateSchema),
    defaultValues: {
      channel: 'LINKEDIN_POST',
      provider: 'ANTHROPIC',
      model: 'claude-sonnet-4-6',
      userPrompt: '',
      temperature: 0.7,
    },
  });

  const provider = form.watch('provider');

  async function onSubmit(values: GenerateFormValues) {
    try {
      const created = await generate.mutateAsync(values);
      toast.success('Draft generated');
      form.reset({ ...values, userPrompt: '' });
      onCreated?.(created.id);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>Channel</Label>
          <Select
            value={form.watch('channel')}
            onValueChange={(v) => form.setValue('channel', v as ContentChannel)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CHANNEL_OPTIONS.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Provider</Label>
          <Select
            value={provider}
            onValueChange={(v) => {
              const p = v as AiProviderKey;
              form.setValue('provider', p);
              const def = PROVIDER_OPTIONS.find((x) => x.value === p)?.defaultModel;
              if (def) form.setValue('model', def);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROVIDER_OPTIONS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="model">Model</Label>
          <Input id="model" {...form.register('model')} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="userPrompt">What should we write?</Label>
        <Textarea
          id="userPrompt"
          rows={4}
          placeholder="Announce our Q3 launch focused on AI workflow automation."
          {...form.register('userPrompt')}
        />
        {form.formState.errors.userPrompt ? (
          <p className="text-xs text-destructive">{form.formState.errors.userPrompt.message}</p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="temperature">Temperature (0–2)</Label>
          <Input
            id="temperature"
            type="number"
            step="0.1"
            min={0}
            max={2}
            {...form.register('temperature')}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={generate.isPending}>
          {generate.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          Generate draft
        </Button>
      </div>
    </form>
  );
}
