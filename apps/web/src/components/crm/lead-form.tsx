'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Plus } from 'lucide-react';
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
import { useCreateLead } from '@/hooks/use-crm';

const schema = z.object({
  firstName: z.string().max(64).optional(),
  lastName: z.string().max(64).optional(),
  email: z.union([z.string().email(), z.literal('')]).optional(),
  phone: z.string().max(32).optional(),
  company: z.string().max(128).optional(),
  jobTitle: z.string().max(128).optional(),
  valueCents: z.coerce.number().int().min(0).optional(),
  source: z.string().max(128).optional(),
});

type Values = z.infer<typeof schema>;

export function CreateLeadDialog({ brandId }: { brandId: string }) {
  const [open, setOpen] = useState(false);
  const create = useCreateLead(brandId);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: {} });

  async function onSubmit(values: Values) {
    try {
      await create.mutateAsync({
        ...values,
        email: values.email || undefined,
      });
      toast.success('Lead created');
      form.reset();
      setOpen(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" /> New lead
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create lead</DialogTitle>
          <DialogDescription>Lead will land in the "New" stage.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="firstName">First name</Label>
              <Input id="firstName" {...form.register('firstName')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lastName">Last name</Label>
              <Input id="lastName" {...form.register('lastName')} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" {...form.register('email')} />
            {form.formState.errors.email ? (
              <p className="text-xs text-destructive">Invalid email</p>
            ) : null}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" {...form.register('phone')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company">Company</Label>
              <Input id="company" {...form.register('company')} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="jobTitle">Job title</Label>
              <Input id="jobTitle" {...form.register('jobTitle')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="source">Source</Label>
              <Input id="source" placeholder="referral, website…" {...form.register('source')} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="valueCents">Deal value (cents)</Label>
            <Input id="valueCents" type="number" min={0} {...form.register('valueCents')} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
