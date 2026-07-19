import { api } from './client';
import type { AnalyticsTimeseriesPoint } from './types';

export interface AnalyticsKpi {
  reach: number;
  impressions: number;
  engagement: number;
  engagementRate: number;
  leads: number;
  conversions: number;
  conversionRate: number;
  revenueCents: number;
  contentPublished: number;
}

export interface TopEvent {
  name: string;
  count: number;
}

export interface ContentPerformanceRow {
  entityId: string;
  title: string | null;
  channel: string | null;
  impressions: number;
  clicks: number;
  likes: number;
  comments: number;
  shares: number;
  ctr: number;
}

export interface LeadsFunnel {
  captured: number;
  qualified: number;
  converted: number;
  captureToQualified: number;
  qualifiedToConverted: number;
}

export interface RevenueSummary {
  grossCents: number;
  refundsCents: number;
  netCents: number;
  transactions: number;
  averageOrderCents: number;
}

export interface TimeseriesPoint extends AnalyticsTimeseriesPoint {
  value: number;
}

type Range = { brandId?: string; from?: string; to?: string };

export const analyticsApi = {
  summary: (range: Range = {}) => api.get<AnalyticsKpi>('/analytics/summary', { query: range }),
  topEvents: (range: Range = {}) => api.get<TopEvent[]>('/analytics/top-events', { query: range }),
  timeseries: (params: Range & { metric: string; bucket?: 'day' | 'hour' | 'week' }) =>
    api.get<TimeseriesPoint[]>('/analytics/timeseries', { query: params }),
  contentPerformance: (range: Range = {}) =>
    api.get<ContentPerformanceRow[]>('/analytics/content-performance', { query: range }),
  leadsFunnel: (range: Range = {}) =>
    api.get<LeadsFunnel>('/analytics/leads-funnel', { query: range }),
  revenue: (range: Range = {}) => api.get<RevenueSummary>('/analytics/revenue', { query: range }),
  track: (body: {
    eventName: string;
    eventType?: string;
    brandId?: string;
    entityType?: string;
    entityId?: string;
    sessionId?: string;
    value?: number;
    currency?: string;
    properties?: Record<string, unknown>;
  }) => api.post<{ id: string }>('/analytics/events', body),
};
