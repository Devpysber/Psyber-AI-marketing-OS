export const BRAND_INTELLIGENCE_QUEUE = 'brand-intelligence';
export const ANALYZE_JOB = 'analyze';

export interface AnalyzeJobData {
  jobId: string;
  brandId: string;
  organizationId: string;
  url: string;
}
