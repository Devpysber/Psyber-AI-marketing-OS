'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  Cpu,
  CreditCard,
  FileLock,
  Flag,
  ListChecks,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV = [
  { label: 'Users', href: '/admin/users', icon: Users },
  { label: 'Organizations', href: '/admin/organizations', icon: Building2 },
  { label: 'AI Usage', href: '/admin/ai-usage', icon: Cpu },
  { label: 'Queues', href: '/admin/queues', icon: ListChecks },
  { label: 'Billing', href: '/admin/billing', icon: CreditCard },
  { label: 'Audit Logs', href: '/admin/audit-logs', icon: FileLock },
  { label: 'Feature Flags', href: '/admin/feature-flags', icon: Flag },
];

export function AdminSidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden h-screen w-64 shrink-0 flex-col border-r bg-card lg:flex">
      <div className="flex h-16 items-center gap-2 border-b px-6">
        <div className="grid h-8 w-8 place-items-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400">
          <Cpu className="h-4 w-4" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">Super Admin</span>
          <span className="text-xs text-muted-foreground">Platform console</span>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                    active
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="border-t p-3">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 rounded-md px-3 py-2 text-xs text-muted-foreground hover:bg-accent"
        >
          <ArrowLeft className="h-3 w-3" />
          Back to app
        </Link>
      </div>
    </aside>
  );
}
