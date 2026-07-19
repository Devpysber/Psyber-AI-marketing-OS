import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  LayoutDashboard,
  Palette,
  Settings,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const SIDEBAR_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Brands', href: '/brands', icon: Palette },
  { label: 'Content Studio', href: '/content', icon: Sparkles },
  { label: 'Social Accounts', href: '/social', icon: Share2 },
  { label: 'Analytics', href: '/analytics', icon: BarChart3 },
  { label: 'CRM', href: '/crm', icon: Users },
  { label: 'Settings', href: '/settings', icon: Settings },
];
