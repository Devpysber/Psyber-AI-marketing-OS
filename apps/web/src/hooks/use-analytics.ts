'use client';

import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '@/lib/api/analytics';

type Range = { brandId?: string; from?: string; to?: string };

export function useAnalyticsSummary(range: Range = {}) {
  return useQuery({
    queryKey: ['analytics', 'summary', range],
    queryFn: () => analyticsApi.summary(range),
  });
}

export function useAnalyticsTimeseries(params: Range & { metric: string; bucket?: 'day' | 'hour' | 'week' }) {
  return useQuery({
    queryKey: ['analytics', 'timeseries', params],
    queryFn: () => analyticsApi.timeseries(params),
  });
}

export function useTopEvents(range: Range = {}) {
  return useQuery({
    queryKey: ['analytics', 'top-events', range],
    queryFn: () => analyticsApi.topEvents(range),
  });
}

export function useContentPerformance(range: Range = {}) {
  return useQuery({
    queryKey: ['analytics', 'content-performance', range],
    queryFn: () => analyticsApi.contentPerformance(range),
  });
}

export function useLeadsFunnel(range: Range = {}) {
  return useQuery({
    queryKey: ['analytics', 'leads-funnel', range],
    queryFn: () => analyticsApi.leadsFunnel(range),
  });
}

export function useRevenue(range: Range = {}) {
  return useQuery({
    queryKey: ['analytics', 'revenue', range],
    queryFn: () => analyticsApi.revenue(range),
  });
}
