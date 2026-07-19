import { api } from './client';

export interface AdminUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  organizationId: string;
  organizationName: string;
  status: string;
  isSuperAdmin: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminOrganization {
  id: string;
  slug: string;
  name: string;
  billingEmail: string | null;
  userCount: number;
  brandCount: number;
  subscriptionStatus: string | null;
  planTier: string | null;
  createdAt: string;
  deletedAt: string | null;
}

export interface AiUsageRow {
  organizationId: string;
  organizationName: string;
  generations: number;
  tokensInput: number;
  tokensOutput: number;
  costCents: number;
}

export interface QueueStats {
  name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: number;
}

export interface BillingOverview {
  mrrCents: number;
  arrCents: number;
  activeSubscriptions: number;
  trialingSubscriptions: number;
  pastDueSubscriptions: number;
  canceledSubscriptions: number;
  subsByTier: Record<string, number>;
  last30dRevenueCents: number;
  last30dPayments: number;
}

export interface AuditLogRow {
  id: string;
  organizationId: string;
  userId: string | null;
  action: string;
  resource: string;
  resourceId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string | null;
  enabledGlobally: boolean;
  rolloutPercentage: number;
  conditions: Record<string, unknown>;
  assignmentCount: number;
}

export interface FlagAssignment {
  organizationId: string;
  organizationName: string;
  enabled: boolean;
  createdAt: string;
}

type Query = Record<string, string | number | undefined>;

export const adminApi = {
  listUsers: (q?: Query) => api.get<AdminUser[]>('/admin/users', { query: q }),
  updateUser: (id: string, body: Partial<Pick<AdminUser, 'isSuperAdmin' | 'status'>>) =>
    api.patch<AdminUser>(`/admin/users/${id}`, body),

  listOrgs: (q?: Query) => api.get<AdminOrganization[]>('/admin/organizations', { query: q }),
  softDeleteOrg: (id: string) => api.delete<void>(`/admin/organizations/${id}`),
  restoreOrg: (id: string) => api.post<void>(`/admin/organizations/${id}/restore`),

  aiUsage: (q?: Query) => api.get<AiUsageRow[]>('/admin/ai-usage', { query: q }),

  queues: () => api.get<QueueStats[]>('/admin/queues'),
  failedJobs: (name: string) => api.get<unknown[]>(`/admin/queues/${name}/failed`),
  retryJob: (name: string, jobId: string) =>
    api.post<{ retried: boolean }>(`/admin/queues/${name}/jobs/${jobId}/retry`),
  removeJob: (name: string, jobId: string) =>
    api.delete<void>(`/admin/queues/${name}/jobs/${jobId}`),
  pauseQueue: (name: string) => api.post<void>(`/admin/queues/${name}/pause`),
  resumeQueue: (name: string) => api.post<void>(`/admin/queues/${name}/resume`),

  billingOverview: () => api.get<BillingOverview>('/admin/billing/overview'),
  auditLogs: (q?: Query) => api.get<AuditLogRow[]>('/admin/audit-logs', { query: q }),

  listFlags: () => api.get<FeatureFlag[]>('/admin/feature-flags'),
  createFlag: (body: { key: string; name: string; description?: string; enabledGlobally?: boolean; rolloutPercentage?: number }) =>
    api.post<FeatureFlag>('/admin/feature-flags', body),
  updateFlag: (key: string, body: Partial<{ enabledGlobally: boolean; rolloutPercentage: number; description: string; name: string }>) =>
    api.patch<FeatureFlag>(`/admin/feature-flags/${key}`, body),
  removeFlag: (key: string) => api.delete<void>(`/admin/feature-flags/${key}`),
  listAssignments: (key: string) => api.get<FlagAssignment[]>(`/admin/feature-flags/${key}/assignments`),
  setAssignment: (key: string, body: { organizationId: string; enabled: boolean }) =>
    api.post<FlagAssignment>(`/admin/feature-flags/${key}/assignments`, body),
  removeAssignment: (key: string, organizationId: string) =>
    api.delete<void>(`/admin/feature-flags/${key}/assignments/${organizationId}`),
};
