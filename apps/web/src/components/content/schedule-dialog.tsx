'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useScheduleContent } from '@/hooks/use-content';

const schema = z.object({
  scheduledAt: z
    .string()
    .min(1, 'Pick a date')
    .refine((v) => new Date(v).getTime() > Date.now(), 'Must be in the future'),
});

type Values = z.infer<typeof schema>;

export function ScheduleDialog({ contentId, brandId }: { contentId: string; brandId: string }) {
  const [open, setOpen] = useState(false);
  const schedule = useScheduleContent(brandId);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { scheduledAt: '' },
  });

  async function onSubmit(values: Values) {
    try {
      await schedule.mutateAsync({
        id: contentId,
        body: { scheduledAt: new Date(values.scheduledAt).toISOString() },
      });
      toast.success('Scheduled');
      setOpen(false);
      form.reset();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <CalendarClock className="mr-2 h-4 w-4" />
          Schedule
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Schedule publish</DialogTitle>
          <DialogDescription>Pick the date and time to publish this content.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="scheduledAt">Publish at</Label>
            <Input id="scheduledAt" type="datetime-local" {...form.register('scheduledAt')} />
            {form.formState.errors.scheduledAt ? (
              <p className="text-xs text-destructive">{form.formState.errors.scheduledAt.message}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={schedule.isPending}>
              {schedule.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
