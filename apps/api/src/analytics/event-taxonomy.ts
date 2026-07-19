export const EVENT_TYPES = {
  CONTENT: 'content',
  REACH: 'reach',
  ENGAGEMENT: 'engagement',
  LEAD: 'lead',
  CONVERSION: 'conversion',
  REVENUE: 'revenue',
} as const;

export const EVENT_NAMES = {
  // Content
  CONTENT_PUBLISHED: 'content.published',
  CONTENT_SCHEDULED: 'content.scheduled',
  CONTENT_FAILED: 'content.failed',
  // Reach
  PAGEVIEW: 'reach.pageview',
  IMPRESSION: 'reach.impression',
  POST_IMPRESSION: 'reach.post_impression',
  // Engagement
  CLICK: 'engagement.click',
  LIKE: 'engagement.like',
  COMMENT: 'engagement.comment',
  SHARE: 'engagement.share',
  // Lead
  LEAD_CAPTURED: 'lead.captured',
  LEAD_QUALIFIED: 'lead.qualified',
  // Conversion
  CONVERSION: 'conversion.completed',
  TRIAL_STARTED: 'conversion.trial_started',
  // Revenue
  REVENUE_BOOKED: 'revenue.booked',
  REFUND: 'revenue.refund',
} as const;

export type EventName = (typeof EVENT_NAMES)[keyof typeof EVENT_NAMES];

export const NAME_TO_TYPE: Record<string, string> = {
  [EVENT_NAMES.CONTENT_PUBLISHED]: EVENT_TYPES.CONTENT,
  [EVENT_NAMES.CONTENT_SCHEDULED]: EVENT_TYPES.CONTENT,
  [EVENT_NAMES.CONTENT_FAILED]: EVENT_TYPES.CONTENT,
  [EVENT_NAMES.PAGEVIEW]: EVENT_TYPES.REACH,
  [EVENT_NAMES.IMPRESSION]: EVENT_TYPES.REACH,
  [EVENT_NAMES.POST_IMPRESSION]: EVENT_TYPES.REACH,
  [EVENT_NAMES.CLICK]: EVENT_TYPES.ENGAGEMENT,
  [EVENT_NAMES.LIKE]: EVENT_TYPES.ENGAGEMENT,
  [EVENT_NAMES.COMMENT]: EVENT_TYPES.ENGAGEMENT,
  [EVENT_NAMES.SHARE]: EVENT_TYPES.ENGAGEMENT,
  [EVENT_NAMES.LEAD_CAPTURED]: EVENT_TYPES.LEAD,
  [EVENT_NAMES.LEAD_QUALIFIED]: EVENT_TYPES.LEAD,
  [EVENT_NAMES.CONVERSION]: EVENT_TYPES.CONVERSION,
  [EVENT_NAMES.TRIAL_STARTED]: EVENT_TYPES.CONVERSION,
  [EVENT_NAMES.REVENUE_BOOKED]: EVENT_TYPES.REVENUE,
  [EVENT_NAMES.REFUND]: EVENT_TYPES.REVENUE,
};

export function classifyEventType(name: string, fallback?: string): string {
  return NAME_TO_TYPE[name] ?? fallback ?? 'custom';
}
