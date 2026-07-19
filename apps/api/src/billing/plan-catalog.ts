import { PlanTier } from '@prisma/client';

export interface PlanSpec {
  code: string;
  tier: PlanTier;
  name: string;
  description: string;
  priceCents: number;
  interval: 'month' | 'year';
  aiCreditsIncluded: number;
  meterLimits: Record<string, number>;
  features: Record<string, boolean | number>;
  position: number;
  isPublic: boolean;
}

export const METER = {
  CONTENT_GENERATED: 'content.generated',
  SOCIAL_PUBLISHES: 'social.publishes',
  AI_TEXT_TOKENS: 'ai.text_tokens',
  AI_IMAGES: 'ai.images',
  BRANDS: 'brands.count',
  TEAM_SEATS: 'team.seats',
} as const;

export type MeterKey = (typeof METER)[keyof typeof METER];

export const PLAN_CATALOG: PlanSpec[] = [
  {
    code: 'starter-monthly',
    tier: PlanTier.STARTER,
    name: 'Starter',
    description: 'Solo marketers getting started.',
    priceCents: 4900,
    interval: 'month',
    aiCreditsIncluded: 500,
    meterLimits: {
      [METER.CONTENT_GENERATED]: 50,
      [METER.SOCIAL_PUBLISHES]: 100,
      [METER.BRANDS]: 1,
      [METER.TEAM_SEATS]: 2,
    },
    features: { aiText: true, aiImages: false, aiVideo: false, customDomain: false },
    position: 0,
    isPublic: true,
  },
  {
    code: 'growth-monthly',
    tier: PlanTier.GROWTH,
    name: 'Growth',
    description: 'Growing teams ready to scale.',
    priceCents: 14900,
    interval: 'month',
    aiCreditsIncluded: 2500,
    meterLimits: {
      [METER.CONTENT_GENERATED]: 500,
      [METER.SOCIAL_PUBLISHES]: 1000,
      [METER.BRANDS]: 3,
      [METER.TEAM_SEATS]: 10,
    },
    features: { aiText: true, aiImages: true, aiVideo: false, customDomain: true },
    position: 1,
    isPublic: true,
  },
  {
    code: 'agency-monthly',
    tier: PlanTier.AGENCY,
    name: 'Agency',
    description: 'Multi-brand agencies and operators.',
    priceCents: 49900,
    interval: 'month',
    aiCreditsIncluded: 10000,
    meterLimits: {
      [METER.CONTENT_GENERATED]: 5000,
      [METER.SOCIAL_PUBLISHES]: 10000,
      [METER.BRANDS]: 25,
      [METER.TEAM_SEATS]: 50,
    },
    features: { aiText: true, aiImages: true, aiVideo: true, customDomain: true, whiteLabel: true },
    position: 2,
    isPublic: true,
  },
  {
    code: 'enterprise-custom',
    tier: PlanTier.ENTERPRISE,
    name: 'Enterprise',
    description: 'Custom-quoted contract with SSO, SLAs, dedicated support.',
    priceCents: 0,
    interval: 'month',
    aiCreditsIncluded: 0,
    meterLimits: {},
    features: { sso: true, sla: true, whiteLabel: true, dedicatedSupport: true },
    position: 3,
    isPublic: false,
  },
];
