-- Psyber AI Marketing OS — raw PostgreSQL DDL
-- Mirrors Prisma schema. Use this if running without prisma migrate.
-- Target: PostgreSQL 16+.

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";  -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pg_trgm";   -- text search
CREATE EXTENSION IF NOT EXISTS "btree_gin"; -- composite gin

-- ============================================================
-- ENUMS
-- ============================================================
CREATE TYPE subscription_status AS ENUM ('TRIALING','ACTIVE','PAST_DUE','CANCELED','EXPIRED');
CREATE TYPE payment_status      AS ENUM ('PENDING','SUCCEEDED','FAILED','REFUNDED');
CREATE TYPE social_platform     AS ENUM ('FACEBOOK','INSTAGRAM','X','LINKEDIN','TIKTOK','YOUTUBE','PINTEREST','THREADS');
CREATE TYPE content_status      AS ENUM ('DRAFT','SCHEDULED','PUBLISHING','PUBLISHED','FAILED','ARCHIVED');
CREATE TYPE asset_type          AS ENUM ('LOGO','COLOR_PALETTE','FONT','GUIDELINE','TEMPLATE','OTHER');
CREATE TYPE ai_provider         AS ENUM ('OPENAI','ANTHROPIC','GOOGLE','MIDJOURNEY','RUNWAY','ELEVENLABS','STABILITY','OTHER');
CREATE TYPE ai_kind             AS ENUM ('TEXT','IMAGE','VIDEO','AUDIO','EMBEDDING');
CREATE TYPE ai_status           AS ENUM ('QUEUED','RUNNING','SUCCEEDED','FAILED','CANCELED');
CREATE TYPE lead_status         AS ENUM ('NEW','CONTACTED','QUALIFIED','UNQUALIFIED','CONVERTED','LOST');
CREATE TYPE notification_channel AS ENUM ('IN_APP','EMAIL','SMS','PUSH','WEBHOOK');
CREATE TYPE notification_status  AS ENUM ('PENDING','SENT','FAILED','READ');
CREATE TYPE audit_action        AS ENUM ('CREATE','UPDATE','DELETE','LOGIN','LOGOUT','EXPORT','IMPORT','PERMISSION_CHANGE','OTHER');

-- ============================================================
-- TENANCY
-- ============================================================
CREATE TABLE organizations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  billing_email TEXT,
  settings      JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ
);
CREATE INDEX idx_orgs_deleted_at ON organizations(deleted_at) WHERE deleted_at IS NULL;

-- ============================================================
-- IDENTITY
-- ============================================================
CREATE TABLE users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email             TEXT NOT NULL,
  password_hash     TEXT NOT NULL,
  first_name        TEXT,
  last_name         TEXT,
  avatar_url        TEXT,
  email_verified_at TIMESTAMPTZ,
  last_login_at     TIMESTAMPTZ,
  mfa_secret        TEXT,
  status            TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ,
  UNIQUE (organization_id, email)
);
CREATE INDEX idx_users_org_active ON users(organization_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_email      ON users(email);

CREATE TABLE refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  user_agent  TEXT,
  ip_address  INET,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_user_exp ON refresh_tokens(user_id, expires_at);

CREATE TABLE api_keys (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  key_hash        TEXT NOT NULL UNIQUE,
  prefix          TEXT NOT NULL,
  last_used_at    TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ,
  scopes          TEXT[] NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at      TIMESTAMPTZ
);
CREATE INDEX idx_apikeys_org_active ON api_keys(organization_id) WHERE revoked_at IS NULL;

-- ============================================================
-- RBAC
-- ============================================================
CREATE TABLE roles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  description     TEXT,
  is_system       BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE (organization_id, name)
);
CREATE INDEX idx_roles_org_active ON roles(organization_id) WHERE deleted_at IS NULL;

CREATE TABLE permissions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key         TEXT NOT NULL UNIQUE,
  resource    TEXT NOT NULL,
  action      TEXT NOT NULL,
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_perms_resource_action ON permissions(resource, action);

CREATE TABLE role_permissions (
  role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id    UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);
CREATE INDEX idx_user_roles_role ON user_roles(role_id);

-- ============================================================
-- BRAND
-- ============================================================
CREATE TABLE brands (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  slug            TEXT NOT NULL,
  name            TEXT NOT NULL,
  domain          TEXT,
  industry        TEXT,
  description     TEXT,
  logo_url        TEXT,
  primary_color   TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE (organization_id, slug)
);
CREATE INDEX idx_brands_org_active ON brands(organization_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_brands_metadata_gin ON brands USING GIN (metadata);

CREATE TABLE brand_assets (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id   UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  type       asset_type NOT NULL,
  name       TEXT NOT NULL,
  url        TEXT NOT NULL,
  mime_type  TEXT,
  size_bytes BIGINT,
  metadata   JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_brand_assets_brand_type ON brand_assets(brand_id, type) WHERE deleted_at IS NULL;

CREATE TABLE brand_voices (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id    UUID NOT NULL UNIQUE REFERENCES brands(id) ON DELETE CASCADE,
  tone        TEXT,
  style       TEXT,
  personality TEXT,
  do_list     TEXT[] NOT NULL DEFAULT '{}',
  dont_list   TEXT[] NOT NULL DEFAULT '{}',
  examples    JSONB NOT NULL DEFAULT '[]',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE competitors (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id   UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  domain     TEXT,
  notes      TEXT,
  metadata   JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_competitors_brand ON competitors(brand_id) WHERE deleted_at IS NULL;

-- ============================================================
-- SOCIAL + CONTENT
-- ============================================================
CREATE TABLE social_accounts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id         UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  platform         social_platform NOT NULL,
  external_id      TEXT NOT NULL,
  handle           TEXT NOT NULL,
  access_token     TEXT NOT NULL,
  refresh_token    TEXT,
  token_expires_at TIMESTAMPTZ,
  scopes           TEXT[] NOT NULL DEFAULT '{}',
  metadata         JSONB NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at       TIMESTAMPTZ,
  UNIQUE (brand_id, platform, external_id)
);
CREATE INDEX idx_social_brand_platform ON social_accounts(brand_id, platform) WHERE deleted_at IS NULL;

CREATE TABLE content_calendars (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id   UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  timezone   TEXT NOT NULL DEFAULT 'UTC',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_calendars_brand ON content_calendars(brand_id) WHERE deleted_at IS NULL;

CREATE TABLE content_posts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id          UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  calendar_id       UUID REFERENCES content_calendars(id) ON DELETE SET NULL,
  social_account_id UUID REFERENCES social_accounts(id) ON DELETE SET NULL,
  status            content_status NOT NULL DEFAULT 'DRAFT',
  caption           TEXT,
  hashtags          TEXT[] NOT NULL DEFAULT '{}',
  scheduled_at      TIMESTAMPTZ,
  published_at      TIMESTAMPTZ,
  external_post_id  TEXT,
  error_message     TEXT,
  metadata          JSONB NOT NULL DEFAULT '{}',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);
CREATE INDEX idx_posts_brand_status_sched ON content_posts(brand_id, status, scheduled_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_posts_due ON content_posts(scheduled_at) WHERE status = 'SCHEDULED' AND deleted_at IS NULL;

-- ============================================================
-- AI / MEDIA
-- ============================================================
CREATE TABLE ai_generations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id        UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  content_post_id UUID REFERENCES content_posts(id) ON DELETE SET NULL,
  provider        ai_provider NOT NULL,
  model           TEXT NOT NULL,
  kind            ai_kind NOT NULL,
  status          ai_status NOT NULL DEFAULT 'QUEUED',
  prompt          TEXT NOT NULL,
  system_prompt   TEXT,
  parameters      JSONB NOT NULL DEFAULT '{}',
  result          JSONB,
  tokens_input    INT,
  tokens_output   INT,
  cost_cents      INT,
  duration_ms     INT,
  error_message   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);
CREATE INDEX idx_ai_brand_kind_status ON ai_generations(brand_id, kind, status, created_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE images (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id        UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  content_post_id UUID REFERENCES content_posts(id) ON DELETE SET NULL,
  url             TEXT NOT NULL,
  thumbnail_url   TEXT,
  width           INT,
  height          INT,
  size_bytes      BIGINT,
  mime_type       TEXT,
  alt_text        TEXT,
  source          TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);
CREATE INDEX idx_images_brand ON images(brand_id) WHERE deleted_at IS NULL;

CREATE TABLE videos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id        UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  content_post_id UUID REFERENCES content_posts(id) ON DELETE SET NULL,
  url             TEXT NOT NULL,
  thumbnail_url   TEXT,
  duration_sec    INT,
  width           INT,
  height          INT,
  size_bytes      BIGINT,
  mime_type       TEXT,
  source          TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);
CREATE INDEX idx_videos_brand ON videos(brand_id) WHERE deleted_at IS NULL;

-- ============================================================
-- LANDING / FORMS / LEADS
-- ============================================================
CREATE TABLE landing_pages (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id      UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  slug          TEXT NOT NULL,
  title         TEXT NOT NULL,
  description   TEXT,
  html_content  TEXT,
  json_content  JSONB NOT NULL DEFAULT '{}',
  published_url TEXT,
  is_published  BOOLEAN NOT NULL DEFAULT false,
  published_at  TIMESTAMPTZ,
  seo_metadata  JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ,
  UNIQUE (brand_id, slug)
);
CREATE INDEX idx_lp_brand_pub ON landing_pages(brand_id, is_published) WHERE deleted_at IS NULL;

CREATE TABLE forms (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id        UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  landing_page_id UUID REFERENCES landing_pages(id) ON DELETE SET NULL,
  name            TEXT NOT NULL,
  fields          JSONB NOT NULL DEFAULT '[]',
  submit_action   JSONB NOT NULL DEFAULT '{}',
  success_message TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);
CREATE INDEX idx_forms_brand ON forms(brand_id) WHERE deleted_at IS NULL;

CREATE TABLE crm_pipelines (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  description     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);
CREATE INDEX idx_pipelines_org ON crm_pipelines(organization_id) WHERE deleted_at IS NULL;

CREATE TABLE pipeline_stages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id UUID NOT NULL REFERENCES crm_pipelines(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  position    INT NOT NULL,
  probability INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ,
  UNIQUE (pipeline_id, position)
);
CREATE INDEX idx_stages_pipeline ON pipeline_stages(pipeline_id) WHERE deleted_at IS NULL;

CREATE TABLE leads (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id          UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  form_id           UUID REFERENCES forms(id) ON DELETE SET NULL,
  pipeline_stage_id UUID REFERENCES pipeline_stages(id) ON DELETE SET NULL,
  email             TEXT,
  phone             TEXT,
  first_name        TEXT,
  last_name         TEXT,
  status            lead_status NOT NULL DEFAULT 'NEW',
  score             INT NOT NULL DEFAULT 0,
  source            TEXT,
  utm               JSONB NOT NULL DEFAULT '{}',
  custom_fields     JSONB NOT NULL DEFAULT '{}',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);
CREATE INDEX idx_leads_brand_status_created ON leads(brand_id, status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_leads_brand_email ON leads(brand_id, email) WHERE deleted_at IS NULL;
CREATE INDEX idx_leads_custom_gin ON leads USING GIN (custom_fields);

-- ============================================================
-- ANALYTICS (partitioned by month)
-- ============================================================
CREATE TABLE analytics_events (
  id              UUID NOT NULL DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  brand_id        UUID,
  event_name      TEXT NOT NULL,
  event_type      TEXT NOT NULL,
  entity_type     TEXT,
  entity_id       UUID,
  user_id         UUID,
  session_id      TEXT,
  properties      JSONB NOT NULL DEFAULT '{}',
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);

CREATE INDEX idx_ae_org_time     ON analytics_events(organization_id, occurred_at DESC);
CREATE INDEX idx_ae_org_brand_ev ON analytics_events(organization_id, brand_id, event_name, occurred_at DESC);
CREATE INDEX idx_ae_entity       ON analytics_events(entity_type, entity_id);
CREATE INDEX idx_ae_props_gin    ON analytics_events USING GIN (properties);

-- Bootstrap partitions (extend via cron job).
CREATE TABLE analytics_events_2026_01 PARTITION OF analytics_events
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE analytics_events_2026_02 PARTITION OF analytics_events
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');

-- ============================================================
-- BILLING
-- ============================================================
CREATE TABLE plans (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  price_cents INT NOT NULL,
  currency    TEXT NOT NULL DEFAULT 'USD',
  interval    TEXT NOT NULL,
  features    JSONB NOT NULL DEFAULT '{}',
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id              UUID NOT NULL REFERENCES plans(id),
  status               subscription_status NOT NULL DEFAULT 'TRIALING',
  external_customer_id TEXT,
  external_sub_id      TEXT,
  trial_ends_at        TIMESTAMPTZ,
  current_period_start TIMESTAMPTZ,
  current_period_end   TIMESTAMPTZ,
  canceled_at          TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at           TIMESTAMPTZ
);
CREATE INDEX idx_subs_org_status   ON subscriptions(organization_id, status);
CREATE INDEX idx_subs_renewal_due  ON subscriptions(current_period_end) WHERE status IN ('ACTIVE','TRIALING');

CREATE TABLE payments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subscription_id     UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  amount_cents        INT NOT NULL,
  currency            TEXT NOT NULL DEFAULT 'USD',
  status              payment_status NOT NULL DEFAULT 'PENDING',
  provider            TEXT NOT NULL,
  external_payment_id TEXT UNIQUE,
  receipt_url         TEXT,
  failure_reason      TEXT,
  paid_at             TIMESTAMPTZ,
  refunded_at         TIMESTAMPTZ,
  metadata            JSONB NOT NULL DEFAULT '{}',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payments_org_status_time ON payments(organization_id, status, created_at DESC);

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
CREATE TABLE notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  channel         notification_channel NOT NULL,
  status          notification_status NOT NULL DEFAULT 'PENDING',
  type            TEXT NOT NULL,
  title           TEXT NOT NULL,
  body            TEXT,
  data            JSONB NOT NULL DEFAULT '{}',
  sent_at         TIMESTAMPTZ,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notif_user_unread ON notifications(organization_id, user_id) WHERE read_at IS NULL;
CREATE INDEX idx_notif_org_status  ON notifications(organization_id, status, created_at DESC);

-- ============================================================
-- AUDIT LOG (partitioned by month)
-- ============================================================
CREATE TABLE audit_logs (
  id              UUID NOT NULL DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  user_id         UUID,
  action          audit_action NOT NULL,
  resource        TEXT NOT NULL,
  resource_id     UUID,
  ip_address      INET,
  user_agent      TEXT,
  changes         JSONB NOT NULL DEFAULT '{}',
  metadata        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE INDEX idx_audit_org_time      ON audit_logs(organization_id, created_at DESC);
CREATE INDEX idx_audit_org_resource  ON audit_logs(organization_id, resource, resource_id);
CREATE INDEX idx_audit_user_time     ON audit_logs(user_id, created_at DESC);

CREATE TABLE audit_logs_2026_01 PARTITION OF audit_logs
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE audit_logs_2026_02 PARTITION OF audit_logs
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');

-- ============================================================
-- updated_at trigger
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DO $$ DECLARE t TEXT;
BEGIN
  FOR t IN
    SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind='r' AND n.nspname='public'
      AND EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema='public' AND table_name=c.relname AND column_name='updated_at')
  LOOP
    EXECUTE format('CREATE TRIGGER trg_%I_updated BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at();', t, t);
  END LOOP;
END $$;

COMMIT;
