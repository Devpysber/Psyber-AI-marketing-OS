export type ContentChannel =
  | 'FACEBOOK_POST'
  | 'INSTAGRAM_POST'
  | 'LINKEDIN_POST'
  | 'BLOG'
  | 'AD_COPY'
  | 'EMAIL'
  | 'WHATSAPP_CAMPAIGN';

export type ContentGenerationStatus =
  | 'PENDING'
  | 'GENERATING'
  | 'READY'
  | 'FAILED'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'ARCHIVED';

export type AiProviderKey = 'OPENAI' | 'ANTHROPIC' | 'GOOGLE';

export type SystemRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'EDITOR' | 'VIEWER';

export interface AuthUser {
  id: string;
  organizationId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  roles: SystemRole[];
  emailVerified: boolean;
  isSuperAdmin: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: string;
}

export interface AuthResponse {
  user: AuthUser;
  tokens: AuthTokens;
}

export interface Brand {
  id: string;
  organizationId: string;
  slug: string;
  name: string;
  domain: string | null;
  industry: string | null;
  description: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContentGeneration {
  id: string;
  brandId: string;
  channel: ContentChannel;
  status: ContentGenerationStatus;
  title: string | null;
  body: string | null;
  variants: unknown[];
  hashtags: string[];
  provider: string | null;
  model: string | null;
  tokensInput: number | null;
  tokensOutput: number | null;
  durationMs: number | null;
  errorMessage: string | null;
  userPrompt: string;
  templateId: string | null;
  approvedAt: string | null;
  approvedById: string | null;
  scheduledAt: string | null;
  publishedAt: string | null;
  socialAccountId: string | null;
  createdAt: string;
}

export interface SocialAccount {
  id: string;
  brandId: string;
  platform: string;
  handle: string;
  externalId: string;
  scopes: string[];
  createdAt: string;
}

export interface Member {
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  roleIds: string[];
  roleNames: string[];
  createdAt: string;
  lastLoginAt: string | null;
}

export type LeadStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'PROPOSAL'
  | 'UNQUALIFIED'
  | 'WON'
  | 'LOST';

export type LeadTaskStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELED';

export interface Lead {
  id: string;
  brandId: string;
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  jobTitle: string | null;
  valueCents: number | null;
  status: LeadStatus;
  score: number;
  source: string | null;
  pipelineStageId: string | null;
  assignedToId: string | null;
  movedToStageAt: string | null;
  closedAt: string | null;
  createdAt: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  position: number;
  probability: number;
  systemKey: LeadStatus | null;
}

export interface Pipeline {
  id: string;
  name: string;
  stages: PipelineStage[];
}

export interface LeadNote {
  id: string;
  leadId: string;
  body: string;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadTask {
  id: string;
  leadId: string;
  title: string;
  description: string | null;
  status: LeadTaskStatus;
  dueAt: string | null;
  completedAt: string | null;
  assignedToId: string | null;
  createdAt: string;
}

export interface AnalyticsTimeseriesPoint {
  bucket: string;
  count: number;
}
