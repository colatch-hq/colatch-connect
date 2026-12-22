// Postgres schema for Colatch Connect network (ported from the D1 build). Run once, idempotent.
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS creators (
  id TEXT PRIMARY KEY,
  handle TEXT UNIQUE NOT NULL,
  name TEXT,
  niche TEXT,
  city TEXT,
  state TEXT,
  language TEXT,
  gender TEXT,
  skills TEXT,
  bio_pitch TEXT,
  portfolio_links TEXT,
  open_to_barter INTEGER NOT NULL DEFAULT 0,
  quality_score INTEGER,
  verified INTEGER NOT NULL DEFAULT 0,
  followers INTEGER,
  following INTEGER,
  media_count INTEGER,
  avg_likes DOUBLE PRECISION,
  avg_comments DOUBLE PRECISION,
  avg_views DOUBLE PRECISION,
  engagement_rate DOUBLE PRECISION,
  bio TEXT,
  profile_pic TEXT,
  website TEXT,
  email TEXT,
  phone TEXT,
  rate_reel INTEGER,
  rate_story INTEGER,
  rate_post INTEGER,
  tier TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  tags TEXT,
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  last_synced_at TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')),
  updated_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')),
  verify_code TEXT,
  owner_verified INTEGER NOT NULL DEFAULT 0,
  upi_id TEXT,
  pan_name TEXT,
  pan_last4 TEXT,
  gstin TEXT
)`,
  `CREATE TABLE IF NOT EXISTS creator_deals (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  campaign_id TEXT,
  brand TEXT,
  deliverable TEXT,
  stage TEXT NOT NULL DEFAULT 'shortlisted',
  fee INTEGER,
  expected_views INTEGER,
  actual_views INTEGER,
  post_url TEXT,
  go_live_date TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')),
  updated_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')),
  application_id TEXT,
  pay_status TEXT NOT NULL DEFAULT 'unfunded',
  funded_at TEXT,
  paid_at TEXT,
  utr TEXT,
  tds_amount INTEGER,
  sow_accepted_at TEXT,
  revisions_included INTEGER NOT NULL DEFAULT 2,
  revisions_used INTEGER NOT NULL DEFAULT 0,
  draft_url TEXT,
  draft_status TEXT NOT NULL DEFAULT 'none',
  draft_submitted_at TEXT,
  auto_approve_at TEXT,
  checklist_json TEXT,
  live_at TEXT,
  track_code TEXT,
  clicks INTEGER NOT NULL DEFAULT 0,
  orders INTEGER,
  likes INTEGER,
  comments INTEGER,
  market_rate INTEGER,
  reward_value INTEGER,
  sales_value INTEGER,
  brand_signoff_at TEXT,
  proof_public INTEGER NOT NULL DEFAULT 0
)`,
  `CREATE TABLE IF NOT EXISTS profile_reviews (
  id TEXT PRIMARY KEY,
  creator_id TEXT,
  handle TEXT NOT NULL,
  score INTEGER,
  summary TEXT,
  report_json TEXT,
  engine TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS creator_accounts (
  id TEXT PRIMARY KEY,
  creator_id TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')),
  last_login_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  brand TEXT,
  brief TEXT,
  raw_brief TEXT,
  deliverables TEXT,
  talent_types TEXT,
  niche TEXT,
  city TEXT,
  languages TEXT,
  gender TEXT,
  min_followers INTEGER,
  max_followers INTEGER,
  creators_needed INTEGER,
  budget_note TEXT,
  budget_total INTEGER,
  deadline TEXT,
  shoot_date TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  source TEXT NOT NULL DEFAULT 'team',
  client_name TEXT,
  client_company TEXT,
  client_email TEXT,
  client_phone TEXT,
  ai_notes TEXT,
  is_open INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')),
  pay_type TEXT NOT NULL DEFAULT 'cash',
  revisions INTEGER NOT NULL DEFAULT 2,
  usage_rights TEXT,
  payment_days INTEGER NOT NULL DEFAULT 30,
  share_token TEXT,
  mandatories TEXT,
  exclusions TEXT,
  brand_url TEXT,
  promised_cpv DOUBLE PRECISION,
  shortlist_due TEXT,
  approve_hours INTEGER NOT NULL DEFAULT 72,
  brand_category TEXT,
  reward_value INTEGER,
  commission_pct DOUBLE PRECISION,
  funded INTEGER NOT NULL DEFAULT 0,
  ref_code TEXT
)`,
  `CREATE TABLE IF NOT EXISTS campaign_applications (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  creator_id TEXT,
  handle TEXT NOT NULL,
  name TEXT,
  email TEXT,
  phone TEXT,
  city TEXT,
  followers INTEGER,
  rate_quote INTEGER,
  pitch TEXT,
  match_score INTEGER,
  match_reasons TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')),
  client_decision TEXT,
  client_note TEXT,
  team_note TEXT,
  reject_reason TEXT
)`,
  `CREATE TABLE IF NOT EXISTS ig_automations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  "trigger" TEXT NOT NULL DEFAULT 'comment',
  keywords TEXT NOT NULL,
  media_id TEXT,
  comment_reply TEXT,
  dm_message TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  fired INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS ig_events (
  id TEXT PRIMARY KEY,
  automation_id TEXT,
  kind TEXT,
  from_username TEXT,
  text TEXT,
  result TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS deal_events (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL,
  by_side TEXT NOT NULL,
  stars INTEGER NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS referral_codes (
  code TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  owner_name TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  referred_type TEXT NOT NULL,
  referred_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS referral_earnings (
  id TEXT PRIMARY KEY,
  referral_id TEXT NOT NULL,
  deal_id TEXT,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  kind TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS team_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')),
  last_login_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_creators_niche ON creators(niche)`,
  `CREATE INDEX IF NOT EXISTS idx_creators_city ON creators(city)`,
  `CREATE INDEX IF NOT EXISTS idx_creators_followers ON creators(followers)`,
  `CREATE INDEX IF NOT EXISTS idx_deals_creator ON creator_deals(creator_id)`,
  `CREATE INDEX IF NOT EXISTS idx_deals_stage ON creator_deals(stage)`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_handle ON profile_reviews(handle)`,
  `CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status)`,
  `CREATE INDEX IF NOT EXISTS idx_apps_campaign ON campaign_applications(campaign_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_apps_unique ON campaign_applications(campaign_id, handle)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_deals_track ON creator_deals(track_code)`,
  `CREATE INDEX IF NOT EXISTS idx_events_deal ON deal_events(deal_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_ratings_once ON ratings(deal_id, by_side)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_refcode_owner ON referral_codes(owner_type, owner_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_referred_once ON referrals(referred_type, referred_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_earning_once ON referral_earnings(referral_id, deal_id, reason)`
];

// v2 — growth layer: creator pitches (reverse briefs). ALTERs use IF NOT EXISTS so re-running is safe.
SCHEMA.push(
  `CREATE TABLE IF NOT EXISTS creator_pitches (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL,
  idea TEXT NOT NULL,
  category TEXT,
  format TEXT,
  occasion TEXT,
  price INTEGER,
  status TEXT NOT NULL DEFAULT 'live',
  requests INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE INDEX IF NOT EXISTS idx_pitches_status ON creator_pitches(status)`,
  `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS pitch_id TEXT`,
  `ALTER TABLE creators ADD COLUMN IF NOT EXISTS show_earnings INTEGER NOT NULL DEFAULT 0`
);

// v3 — "Build first" batch from the 100-feature plan.
SCHEMA.push(
  `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS featured_until TEXT`,
  `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS rush INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS brand_verified INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS held_reason TEXT`,
  `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS brief_score INTEGER`,
  `CREATE TABLE IF NOT EXISTS bypass_reports (
  id TEXT PRIMARY KEY,
  deal_id TEXT,
  campaign_id TEXT,
  reporter_side TEXT NOT NULL,
  reporter_id TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE TABLE IF NOT EXISTS brand_roster (
  id TEXT PRIMARY KEY,
  brand_email TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS'))
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_roster_once ON brand_roster(brand_email, creator_id)`
);

// ---------------------------------------------------------------------------------------------
// Versioned migrations (v4 onward). Each runs once, inside a transaction, in order.
// Never edit a migration that has shipped; add a new one.
export const MIGRATIONS = [
  {
    version: 4,
    note: "Production hardening: roles, session revocation, login throttling, password resets, audit log, finance ledger, notification outbox, integrity constraints",
    statements: [
      // Team roles: owner > admin > finance / shortlist > viewer. The first account keeps full rights.
      `UPDATE team_users SET role='owner' WHERE id = (SELECT id FROM team_users ORDER BY created_at ASC LIMIT 1) AND role='admin'`,
      `ALTER TABLE team_users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1`,
      `ALTER TABLE team_users ADD COLUMN IF NOT EXISTS disabled_at TEXT`,
      `ALTER TABLE creator_accounts ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1`,
      `ALTER TABLE creator_accounts ADD COLUMN IF NOT EXISTS email_verified_at TEXT`,
      `CREATE TABLE IF NOT EXISTS login_attempts (
        id BIGSERIAL PRIMARY KEY,
        key TEXT NOT NULL,
        ok INTEGER NOT NULL DEFAULT 0,
        at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX IF NOT EXISTS idx_login_attempts_key_at ON login_attempts(key, at)`,
      `CREATE TABLE IF NOT EXISTS password_resets (
        token_hash TEXT PRIMARY KEY,
        user_kind TEXT NOT NULL CHECK (user_kind IN ('creator','team')),
        user_id TEXT NOT NULL,
        created_by TEXT,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS audit_log (
        id BIGSERIAL PRIMARY KEY,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        actor_kind TEXT NOT NULL,
        actor_id TEXT,
        action TEXT NOT NULL,
        entity TEXT,
        entity_id TEXT,
        detail JSONB
      )`,
      `CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity, entity_id)`,
      // Money: append-only ledger in paise. A record exists only when a person confirmed a real transfer.
      `CREATE TABLE IF NOT EXISTS finance_ledger (
        id BIGSERIAL PRIMARY KEY,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        kind TEXT NOT NULL CHECK (kind IN ('brand_payment_received','creator_payout_sent','brand_refund_sent','referral_payout_sent','adjustment')),
        campaign_id TEXT,
        deal_id TEXT,
        amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
        tds_paise BIGINT NOT NULL DEFAULT 0 CHECK (tds_paise >= 0),
        utr TEXT,
        method TEXT,
        note TEXT,
        actor_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL UNIQUE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_ledger_deal ON finance_ledger(deal_id)`,
      `CREATE INDEX IF NOT EXISTS idx_ledger_campaign ON finance_ledger(campaign_id)`,
      // One payout and one brand payment per deal; the same bank reference can't be used twice.
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_one_payout ON finance_ledger(deal_id) WHERE kind='creator_payout_sent'`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_one_funding ON finance_ledger(deal_id) WHERE kind='brand_payment_received' AND deal_id IS NOT NULL`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_utr ON finance_ledger(kind, utr) WHERE utr IS NOT NULL AND utr <> ''`,
      `CREATE OR REPLACE FUNCTION ledger_append_only() RETURNS trigger AS $$
       BEGIN RAISE EXCEPTION 'finance_ledger is append-only'; END; $$ LANGUAGE plpgsql`,
      `DROP TRIGGER IF EXISTS trg_ledger_append_only ON finance_ledger`,
      `CREATE TRIGGER trg_ledger_append_only BEFORE UPDATE OR DELETE ON finance_ledger FOR EACH ROW EXECUTE FUNCTION ledger_append_only()`,
      // Notification outbox. Nothing is marked sent unless the provider accepted it.
      `CREATE TABLE IF NOT EXISTS notifications (
        id BIGSERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        channel TEXT NOT NULL CHECK (channel IN ('email','whatsapp')),
        to_kind TEXT NOT NULL,
        to_id TEXT,
        to_address TEXT,
        template TEXT NOT NULL,
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        dedupe_key TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed','not_configured','skipped')),
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        sent_at TIMESTAMPTZ
      )`,
      `CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications(status, created_at)`,
      // Integrity: one deal per application, one application per creator per campaign.
      // Created only if existing rows already satisfy it; otherwise the live site keeps running and
      // the conflict is listed under app_settings 'migration_warnings' for the team to resolve by hand.
      `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM creator_deals WHERE application_id IS NOT NULL GROUP BY application_id HAVING COUNT(*) > 1) THEN CREATE UNIQUE INDEX IF NOT EXISTS idx_deals_one_per_application ON creator_deals(application_id) WHERE application_id IS NOT NULL; ELSE INSERT INTO app_settings (key, value) VALUES ('migration_warnings', 'duplicates block idx_deals_one_per_application') ON CONFLICT (key) DO UPDATE SET value = app_settings.value || '; duplicates block idx_deals_one_per_application'; END IF; END $$`,
      // Created only if existing rows already satisfy it; otherwise the live site keeps running and
      // the conflict is listed under app_settings 'migration_warnings' for the team to resolve by hand.
      `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM campaign_applications WHERE creator_id IS NOT NULL GROUP BY campaign_id, creator_id HAVING COUNT(*) > 1) THEN CREATE UNIQUE INDEX IF NOT EXISTS idx_apps_one_per_creator ON campaign_applications(campaign_id, creator_id) WHERE creator_id IS NOT NULL; ELSE INSERT INTO app_settings (key, value) VALUES ('migration_warnings', 'duplicates block idx_apps_one_per_creator') ON CONFLICT (key) DO UPDATE SET value = app_settings.value || '; duplicates block idx_apps_one_per_creator'; END IF; END $$`,
      // One off-platform report per deal per side, ever, so a bounty can't be earned twice on one deal.
      // Created only if existing rows already satisfy it; otherwise the live site keeps running and
      // the conflict is listed under app_settings 'migration_warnings' for the team to resolve by hand.
      `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM bypass_reports WHERE deal_id IS NOT NULL GROUP BY deal_id, reporter_side HAVING COUNT(*) > 1) THEN CREATE UNIQUE INDEX IF NOT EXISTS idx_bypass_once ON bypass_reports(deal_id, reporter_side) WHERE deal_id IS NOT NULL; ELSE INSERT INTO app_settings (key, value) VALUES ('migration_warnings', 'duplicates block idx_bypass_once') ON CONFLICT (key) DO UPDATE SET value = app_settings.value || '; duplicates block idx_bypass_once'; END IF; END $$`,
      // Prices are frozen when the brand pays, so receipts and reports never change afterwards.
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS fee_pct NUMERIC(5,2)`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS brand_paid_paise BIGINT`,
      // Someone joining with the handle of a creator Colatch already imported gets a pending claim:
      // no access to that creator's deals or payout details until the team verifies ownership.
      `ALTER TABLE creator_accounts ADD COLUMN IF NOT EXISTS claim_status TEXT NOT NULL DEFAULT 'own'`,
      `ALTER TABLE creator_accounts ADD COLUMN IF NOT EXISTS claim_verified_by TEXT`,
      `CREATE INDEX IF NOT EXISTS idx_deals_campaign ON creator_deals(campaign_id)`,
      `CREATE INDEX IF NOT EXISTS idx_apps_creator ON campaign_applications(creator_id)`,
      `CREATE INDEX IF NOT EXISTS idx_campaigns_token ON campaigns(share_token)`,
      `CREATE INDEX IF NOT EXISTS idx_earnings_owner ON referral_earnings(owner_type, owner_id)`,
    ],
  },
  {
    version: 5,
    note: "Brand accounts, email verification, disputes, creator uploads, app error log. Additive only: nothing dropped or rewritten.",
    statements: [
      `CREATE TABLE IF NOT EXISTS brand_accounts (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        name TEXT,
        company TEXT,
        phone TEXT,
        website TEXT,
        gstin TEXT,
        session_version INTEGER NOT NULL DEFAULT 1,
        email_verified_at TIMESTAMPTZ,
        verified_by TEXT,
        disabled_at TIMESTAMPTZ,
        last_login_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS brand_account_id TEXT`,
      `CREATE INDEX IF NOT EXISTS idx_campaigns_brand_account ON campaigns(brand_account_id)`,
      `CREATE INDEX IF NOT EXISTS idx_campaigns_client_email ON campaigns(LOWER(client_email))`,
      // Password resets now also serve brand accounts.
      `ALTER TABLE password_resets DROP CONSTRAINT IF EXISTS password_resets_user_kind_check`,
      `ALTER TABLE password_resets ADD CONSTRAINT password_resets_user_kind_check CHECK (user_kind IN ('creator','team','brand'))`,
      // One-time email verification links (only the hash is stored).
      `CREATE TABLE IF NOT EXISTS email_verifications (
        token_hash TEXT PRIMARY KEY,
        user_kind TEXT NOT NULL CHECK (user_kind IN ('creator','brand')),
        user_id TEXT NOT NULL,
        email TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      // Disputes on a deal, raised by creator, brand or team; resolved by the team with a written outcome.
      `CREATE TABLE IF NOT EXISTS disputes (
        id TEXT PRIMARY KEY,
        deal_id TEXT NOT NULL,
        raised_by_kind TEXT NOT NULL CHECK (raised_by_kind IN ('creator','brand','team')),
        raised_by_id TEXT,
        reason TEXT NOT NULL,
        detail TEXT,
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','rejected')),
        resolution TEXT,
        resolved_by TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        resolved_at TIMESTAMPTZ
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_dispute_one_open ON disputes(deal_id, raised_by_kind) WHERE status = 'open'`,
      // Files creators upload for their portfolio (stored in Vercel Blob when it is configured).
      `CREATE TABLE IF NOT EXISTS creator_media (
        id TEXT PRIMARY KEY,
        creator_id TEXT NOT NULL,
        url TEXT NOT NULL,
        content_type TEXT NOT NULL,
        bytes INTEGER NOT NULL,
        caption TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX IF NOT EXISTS idx_creator_media_creator ON creator_media(creator_id)`,
      // Server errors, so problems are visible to the team instead of only in hosting logs.
      `CREATE TABLE IF NOT EXISTS app_errors (
        id BIGSERIAL PRIMARY KEY,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        source TEXT NOT NULL,
        message TEXT NOT NULL,
        digest TEXT,
        detail JSONB
      )`,
      `CREATE INDEX IF NOT EXISTS idx_app_errors_at ON app_errors(at)`,
    ],
  },
  {
    version: 6,
    note: "Competitive parity batch: deal messaging, audience demographics and other platforms, gifting shipments, usage-rights expiry, scheduled jobs, outgoing webhooks. Additive only.",
    statements: [
      // Messages inside a deal between creator, brand and the Colatch team (contact details are scrubbed on write).
      `CREATE TABLE IF NOT EXISTS deal_messages (
        id TEXT PRIMARY KEY,
        deal_id TEXT NOT NULL,
        sender_kind TEXT NOT NULL CHECK (sender_kind IN ('creator','brand','team')),
        sender_id TEXT,
        body TEXT NOT NULL,
        scrubbed BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX IF NOT EXISTS idx_deal_messages_deal ON deal_messages(deal_id, created_at)`,
      `CREATE TABLE IF NOT EXISTS deal_reads (
        deal_id TEXT NOT NULL,
        reader_kind TEXT NOT NULL CHECK (reader_kind IN ('creator','brand','team')),
        reader_id TEXT NOT NULL,
        last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (deal_id, reader_kind, reader_id)
      )`,
      // Audience demographics, self-reported from the creator's Instagram Insights until an official API is connected.
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS audience JSONB`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS audience_source TEXT`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS audience_updated_at TIMESTAMPTZ`,
      // Platforms beyond Instagram.
      `CREATE TABLE IF NOT EXISTS creator_platforms (
        creator_id TEXT NOT NULL,
        platform TEXT NOT NULL CHECK (platform IN ('youtube','moj','josh','sharechat','snapchat','linkedin','x','facebook','threads','tiktok')),
        handle TEXT NOT NULL,
        url TEXT,
        followers INTEGER,
        avg_views INTEGER,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (creator_id, platform)
      )`,
      // Gifting and product seeding: the creator's private shipping address (team-only) and shipments per deal.
      `CREATE TABLE IF NOT EXISTS creator_addresses (
        creator_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        line1 TEXT NOT NULL,
        line2 TEXT,
        city TEXT NOT NULL,
        state TEXT,
        pincode TEXT NOT NULL,
        phone TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS shipments (
        id TEXT PRIMARY KEY,
        deal_id TEXT NOT NULL,
        product TEXT,
        carrier TEXT,
        awb TEXT,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','shipped','delivered','returned')),
        note TEXT,
        created_by TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        shipped_at TIMESTAMPTZ,
        delivered_at TIMESTAMPTZ
      )`,
      `CREATE INDEX IF NOT EXISTS idx_shipments_deal ON shipments(deal_id)`,
      // Usage rights per deal, so expiry can be tracked and flagged.
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS usage_channels TEXT`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS usage_months INTEGER`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS usage_starts_at TIMESTAMPTZ`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS usage_expires_at TIMESTAMPTZ`,
      // Scheduled jobs: last run per job, and one row per reminder so nothing is sent twice.
      `CREATE TABLE IF NOT EXISTS cron_runs (
        job TEXT PRIMARY KEY,
        last_run_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_result TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS reminders_sent (
        key TEXT PRIMARY KEY,
        sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      // Outgoing webhooks (Zapier, Make, Slack, a CRM) for deal and campaign events, with a delivery log.
      `CREATE TABLE IF NOT EXISTS webhooks (
        id TEXT PRIMARY KEY,
        url TEXT NOT NULL,
        secret TEXT NOT NULL,
        events TEXT NOT NULL,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_status INTEGER,
        last_at TIMESTAMPTZ
      )`,
      `CREATE TABLE IF NOT EXISTS webhook_deliveries (
        id TEXT PRIMARY KEY,
        webhook_id TEXT NOT NULL,
        event TEXT NOT NULL,
        payload JSONB NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered','failed')),
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        delivered_at TIMESTAMPTZ
      )`,
      `CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status, created_at)`,
    ],
  },
  {
    // Release 1: Claude key usage log, AI search cache and search log; trigram indexes for fast free-text creator search.
    version: 7,
    statements: [
      `CREATE TABLE IF NOT EXISTS ai_usage (
        id BIGSERIAL PRIMARY KEY,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        feature TEXT NOT NULL,
        model TEXT,
        ok INTEGER NOT NULL DEFAULT 1,
        ms INTEGER,
        input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
        output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
        error TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_ai_usage_at ON ai_usage(at)`,
      `CREATE TABLE IF NOT EXISTS ai_search_cache (
        key TEXT PRIMARY KEY,
        filters JSONB NOT NULL,
        at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS search_log (
        id BIGSERIAL PRIMARY KEY,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        actor TEXT,
        mode TEXT NOT NULL,
        filters JSONB,
        results INTEGER NOT NULL DEFAULT 0,
        ms INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_search_log_at ON search_log(at)`,
      // pg_trgm makes the LIKE '%word%' searches use indexes. If the database refuses the extension, search still works, just slower.
      `DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS pg_trgm; EXCEPTION WHEN OTHERS THEN NULL; END $$`,
      `DO $$ BEGIN
         IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
           CREATE INDEX IF NOT EXISTS idx_creators_trgm_skills ON creators USING gin (skills gin_trgm_ops);
           CREATE INDEX IF NOT EXISTS idx_creators_trgm_niche ON creators USING gin (niche gin_trgm_ops);
           CREATE INDEX IF NOT EXISTS idx_creators_trgm_tags ON creators USING gin (tags gin_trgm_ops);
           CREATE INDEX IF NOT EXISTS idx_creators_trgm_city ON creators USING gin (city gin_trgm_ops);
           CREATE INDEX IF NOT EXISTS idx_creators_trgm_name ON creators USING gin (name gin_trgm_ops);
           CREATE INDEX IF NOT EXISTS idx_creators_trgm_language ON creators USING gin (language gin_trgm_ops);
         END IF;
       END $$`,
      `CREATE INDEX IF NOT EXISTS idx_creators_followers ON creators(followers)`,
    ],
  },
  {
    // Release 1.1 hardening: who made each Claude call (for per-person daily caps) and Anthropic's request id (for support).
    version: 8,
    statements: [
      `ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS actor TEXT`,
      `ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS request_id TEXT`,
      `CREATE INDEX IF NOT EXISTS idx_ai_usage_actor_at ON ai_usage(actor, at)`,
    ],
  },
  {
    // Discovery agent: finds public Indian creators on the web, confirms them through official APIs, and queues them
    // for a human to approve. Nothing reaches the creators table without a person clicking Approve.
    version: 9,
    statements: [
      `CREATE TABLE IF NOT EXISTS discovery_runs (
        id TEXT PRIMARY KEY,
        brief TEXT NOT NULL,
        requested_by TEXT,
        state TEXT NOT NULL DEFAULT 'running',
        searches INTEGER NOT NULL DEFAULT 0,
        found INTEGER NOT NULL DEFAULT 0,
        added INTEGER NOT NULL DEFAULT 0,
        error TEXT,
        started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        finished_at TIMESTAMPTZ
      )`,
      `CREATE INDEX IF NOT EXISTS idx_discovery_runs_started ON discovery_runs(started_at)`,
      `CREATE TABLE IF NOT EXISTS creator_candidates (
        id TEXT PRIMARY KEY,
        run_id TEXT,
        platform TEXT NOT NULL,
        handle TEXT NOT NULL,
        name TEXT,
        city TEXT,
        niche TEXT,
        language TEXT,
        claimed_followers TEXT,
        evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
        handle_in_sources INTEGER NOT NULL DEFAULT 0,
        confirm_status TEXT NOT NULL DEFAULT 'not_checked',
        confirm_note TEXT,
        confirmed JSONB,
        confirmed_at TIMESTAMPTZ,
        review TEXT NOT NULL DEFAULT 'pending',
        reviewed_by TEXT,
        reviewed_at TIMESTAMPTZ,
        creator_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_candidates_platform_handle ON creator_candidates(platform, lower(handle))`,
      `CREATE INDEX IF NOT EXISTS idx_candidates_review ON creator_candidates(review, created_at)`,
      `CREATE TABLE IF NOT EXISTS creator_suppressions (
        key TEXT PRIMARY KEY,
        reason TEXT,
        at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS creator_removal_requests (
        id TEXT PRIMARY KEY,
        platform TEXT,
        handle TEXT NOT NULL,
        contact TEXT,
        note TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        handled_by TEXT,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        handled_at TIMESTAMPTZ
      )`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS youtube_channel_id TEXT`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS youtube_handle TEXT`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS youtube_subscribers BIGINT`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS youtube_observed_at TIMESTAMPTZ`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS source_url TEXT`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS discovered_by TEXT`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS metrics_source TEXT`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS evidence JSONB`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_creators_youtube_channel ON creators(youtube_channel_id) WHERE youtube_channel_id IS NOT NULL`,
    ],
  },
  {
    // Feature parity: GST invoices, signed contracts, API keys, partnership-ads access, automatic post tracking,
    // Shopify sales attribution, payment links, creator Instagram connect. Additive only.
    version: 10,
    statements: [
      // Invoices. Numbers are gapless per financial year; an invoice is never deleted, only cancelled.
      `CREATE TABLE IF NOT EXISTS invoice_counters (
        fy TEXT PRIMARY KEY,
        next INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS invoices (
        id TEXT PRIMARY KEY,
        number TEXT NOT NULL UNIQUE,
        fy TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'fee',
        deal_id TEXT,
        campaign_id TEXT,
        token TEXT NOT NULL UNIQUE,
        supplier JSONB NOT NULL,
        buyer JSONB NOT NULL,
        place_of_supply TEXT NOT NULL,
        lines JSONB NOT NULL,
        taxable_paise BIGINT NOT NULL,
        cgst_paise BIGINT NOT NULL DEFAULT 0,
        sgst_paise BIGINT NOT NULL DEFAULT 0,
        igst_paise BIGINT NOT NULL DEFAULT 0,
        other_paise BIGINT NOT NULL DEFAULT 0,
        total_paise BIGINT NOT NULL,
        status TEXT NOT NULL DEFAULT 'issued',
        cancel_reason TEXT,
        issued_by TEXT NOT NULL,
        issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        cancelled_at TIMESTAMPTZ
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_one_per_deal ON invoices(deal_id, kind) WHERE status='issued' AND deal_id IS NOT NULL`,
      `CREATE INDEX IF NOT EXISTS idx_invoices_issued ON invoices(issued_at)`,
      `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS bill_name TEXT`,
      `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS bill_gstin TEXT`,
      `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS bill_address TEXT`,
      `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS bill_state TEXT`,
      // Contracts: the exact text is frozen with its SHA-256; each party signs through its own link.
      `CREATE TABLE IF NOT EXISTS deal_contracts (
        id TEXT PRIMARY KEY,
        deal_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        body TEXT NOT NULL,
        body_hash TEXT NOT NULL,
        terms_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'sent',
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        signed_at TIMESTAMPTZ,
        void_reason TEXT
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_contracts_version ON deal_contracts(deal_id, version)`,
      `CREATE TABLE IF NOT EXISTS contract_signatures (
        id TEXT PRIMARY KEY,
        contract_id TEXT NOT NULL,
        party TEXT NOT NULL CHECK (party IN ('creator','brand','colatch')),
        token TEXT UNIQUE,
        name TEXT,
        email TEXT,
        ip TEXT,
        user_agent TEXT,
        signed_at TIMESTAMPTZ
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_signatures_party ON contract_signatures(contract_id, party)`,
      // Public read API keys. Only a SHA-256 of the key is stored.
      `CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_used_at TIMESTAMPTZ,
        uses INTEGER NOT NULL DEFAULT 0,
        revoked_at TIMESTAMPTZ
      )`,
      `CREATE TABLE IF NOT EXISTS api_calls (
        key_id TEXT NOT NULL,
        minute TEXT NOT NULL,
        n INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (key_id, minute)
      )`,
      // Partnership ads / whitelisting access per deal.
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS ads_access TEXT NOT NULL DEFAULT 'none'`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS ads_code TEXT`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS ads_note TEXT`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS ads_updated_at TIMESTAMPTZ`,
      // Automatic post tracking: one row per check, so the brand sees the curve, not just the last number.
      `CREATE TABLE IF NOT EXISTS post_metrics (
        id BIGSERIAL PRIMARY KEY,
        deal_id TEXT NOT NULL,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        source TEXT NOT NULL,
        views BIGINT,
        likes BIGINT,
        comments BIGINT,
        disclosure TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_post_metrics_deal ON post_metrics(deal_id, at)`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS tracked_at TIMESTAMPTZ`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS track_note TEXT`,
      `ALTER TABLE creator_deals ADD COLUMN IF NOT EXISTS disclosure TEXT`,
      // Shopify: each campaign can get its own webhook secret; orders using a deal's code are counted once.
      `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS shop_secret TEXT`,
      `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS shop_domain TEXT`,
      `CREATE TABLE IF NOT EXISTS attributed_orders (
        source TEXT NOT NULL,
        order_id TEXT NOT NULL,
        deal_id TEXT NOT NULL,
        campaign_id TEXT,
        code TEXT,
        amount_paise BIGINT NOT NULL DEFAULT 0,
        currency TEXT,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (source, order_id)
      )`,
      // Payment requests to brands (UPI QR now; a payment partner's link once connected).
      `CREATE TABLE IF NOT EXISTS payment_requests (
        id TEXT PRIMARY KEY,
        deal_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        amount_paise BIGINT NOT NULL,
        link_id TEXT,
        url TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        paid_ref TEXT,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        paid_at TIMESTAMPTZ
      )`,
      `CREATE INDEX IF NOT EXISTS idx_payreq_deal ON payment_requests(deal_id)`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_payreq_link ON payment_requests(provider, link_id) WHERE link_id IS NOT NULL`,
      // Creator's own Instagram, connected with Instagram Login. The token is sealed like the Claude key.
      `CREATE TABLE IF NOT EXISTS creator_ig_links (
        creator_id TEXT PRIMARY KEY,
        ig_user_id TEXT NOT NULL,
        username TEXT,
        token JSONB NOT NULL,
        expires_at TIMESTAMPTZ,
        connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        refreshed_at TIMESTAMPTZ,
        last_error TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS oauth_states (
        state TEXT PRIMARY KEY,
        creator_id TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
    ],
  },
  {
    // Speed: indexes for the queries the dashboard, jobs, API and deal pages run most. Indexes only.
    version: 11,
    statements: [
      `CREATE INDEX IF NOT EXISTS idx_deals_pay_status ON creator_deals(pay_status)`,
      `CREATE INDEX IF NOT EXISTS idx_deals_updated ON creator_deals(updated_at)`,
      `CREATE INDEX IF NOT EXISTS idx_deals_live ON creator_deals(live_at) WHERE live_at IS NOT NULL`,
      `CREATE INDEX IF NOT EXISTS idx_deals_tracked ON creator_deals(tracked_at NULLS FIRST) WHERE live_at IS NOT NULL`,
      `CREATE INDEX IF NOT EXISTS idx_invoices_deal ON invoices(deal_id)`,
      `CREATE INDEX IF NOT EXISTS idx_campaigns_created ON campaigns(created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_creators_status ON creators(status)`,
      `CREATE INDEX IF NOT EXISTS idx_deal_events_deal_at ON deal_events(deal_id, created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_payreq_open ON payment_requests(deal_id) WHERE status = 'open'`,
      `CREATE INDEX IF NOT EXISTS idx_ig_links_refreshed ON creator_ig_links(refreshed_at)`,
      `CREATE INDEX IF NOT EXISTS idx_api_calls_minute ON api_calls(minute)`,
      `CREATE INDEX IF NOT EXISTS idx_oauth_states_created ON oauth_states(created_at)`,
    ],
  },
  {
    // Discovery plan: a list of briefs run one after another to build the creator base. Additive only.
    version: 12,
    statements: [
      `CREATE TABLE IF NOT EXISTS discovery_plan (
        id TEXT PRIMARY KEY,
        position INTEGER NOT NULL,
        brief TEXT NOT NULL UNIQUE,
        state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','done','failed','skipped')),
        run_id TEXT,
        found INTEGER NOT NULL DEFAULT 0,
        added INTEGER NOT NULL DEFAULT 0,
        note TEXT,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        started_at TIMESTAMPTZ,
        done_at TIMESTAMPTZ
      )`,
      `CREATE INDEX IF NOT EXISTS idx_discovery_plan_queue ON discovery_plan(state, position)`,
    ],
  },
  {
    // Mass campaigns: thousands of creators sourced by vendors through tracked links, approved by the client in
    // bulk, then followed to policy (if any), content, live post and payment. See lib/net/mass.ts. Additive only.
    version: 13,
    statements: [
      `CREATE TABLE IF NOT EXISTS mass_campaigns (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        client TEXT,
        brief TEXT,
        target INTEGER NOT NULL CHECK (target > 0),
        weekly_target INTEGER NOT NULL DEFAULT 0,
        starts_on DATE NOT NULL,
        ends_on DATE NOT NULL,
        needs_policy INTEGER NOT NULL DEFAULT 0,
        needs_draft INTEGER NOT NULL DEFAULT 1,
        payout_paise BIGINT NOT NULL DEFAULT 0 CHECK (payout_paise >= 0),
        client_token TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'setup' CHECK (status IN ('setup','open','paused','closed')),
        clearance_ref TEXT,
        clearance_by TEXT,
        clearance_at TIMESTAMPTZ,
        next_ref INTEGER NOT NULL DEFAULT 1,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS mass_vendors (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL REFERENCES mass_campaigns(id),
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        email TEXT,
        manager_id TEXT,
        target INTEGER NOT NULL DEFAULT 0,
        join_token TEXT NOT NULL UNIQUE,
        portal_token TEXT NOT NULL UNIQUE,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (campaign_id, code)
      )`,
      `CREATE TABLE IF NOT EXISTS mass_creators (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL REFERENCES mass_campaigns(id),
        vendor_id TEXT NOT NULL REFERENCES mass_vendors(id),
        ref TEXT NOT NULL,
        token TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT NOT NULL,
        platform TEXT NOT NULL,
        handle TEXT NOT NULL,
        followers INTEGER,
        category TEXT,
        city TEXT,
        state TEXT,
        language TEXT,
        consent_version TEXT NOT NULL,
        consent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        review TEXT NOT NULL DEFAULT 'new' CHECK (review IN ('new','ok','rejected')),
        reviewed_at TIMESTAMPTZ,
        client TEXT CHECK (client IN ('approved','rejected')),
        client_at TIMESTAMPTZ,
        reject_reason TEXT,
        policy TEXT NOT NULL DEFAULT 'none' CHECK (policy IN ('none','applied','issued','failed')),
        policy_ref TEXT,
        policy_at TIMESTAMPTZ,
        draft TEXT NOT NULL DEFAULT 'none' CHECK (draft IN ('none','submitted','changes','approved')),
        draft_url TEXT,
        draft_note TEXT,
        draft_at TIMESTAMPTZ,
        live_url TEXT,
        live_at TIMESTAMPTZ,
        live_ok_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        paid_ref TEXT,
        dropped_at TIMESTAMPTZ,
        drop_reason TEXT,
        moved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (campaign_id, ref)
      )`,
      // One person, one place in a campaign. The first registration owns the vendor credit.
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_mass_creators_handle ON mass_creators(campaign_id, platform, handle)`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_mass_creators_phone ON mass_creators(campaign_id, phone)`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_mass_creators_email ON mass_creators(campaign_id, email)`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_mass_creators_live ON mass_creators(campaign_id, live_url) WHERE live_url IS NOT NULL`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_mass_creators_paid_ref ON mass_creators(campaign_id, paid_ref) WHERE paid_ref IS NOT NULL`,
      `CREATE INDEX IF NOT EXISTS idx_mass_creators_vendor ON mass_creators(vendor_id, created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_mass_creators_created ON mass_creators(campaign_id, created_at)`,
      `CREATE TABLE IF NOT EXISTS mass_duplicates (
        id BIGSERIAL PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        vendor_id TEXT NOT NULL,
        creator_id TEXT,
        field TEXT NOT NULL,
        at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX IF NOT EXISTS idx_mass_duplicates_vendor ON mass_duplicates(campaign_id, vendor_id)`,
      // Every change to a creator, who made it and when. Never edited.
      `CREATE TABLE IF NOT EXISTS mass_events (
        id BIGSERIAL PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        creator_id TEXT NOT NULL,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        actor_kind TEXT NOT NULL,
        actor_id TEXT,
        action TEXT NOT NULL,
        note TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_mass_events_creator ON mass_events(creator_id, at)`,
      // Money the client sent for creator payouts. Payouts can never go past this total.
      `CREATE TABLE IF NOT EXISTS mass_funds (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL REFERENCES mass_campaigns(id),
        amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
        bank_ref TEXT NOT NULL,
        recorded_by TEXT NOT NULL,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (campaign_id, bank_ref)
      )`,
    ],
  },
  {
    // Instagram photos and live numbers for creators already in the database (lib/net/igphotos.ts). Additive only.
    version: 14,
    statements: [
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS ig_checked_at TIMESTAMPTZ`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS ig_note TEXT`,
      `CREATE INDEX IF NOT EXISTS idx_creators_ig_checked ON creators(ig_checked_at NULLS FIRST)`,
    ],
  },
  {
    // Mass campaigns, after the stress test: fees, vendor payments, client refunds, named client approvals, link expiry.
    version: 15,
    statements: [
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS client_email TEXT`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS agency_fee_approved_paise BIGINT NOT NULL DEFAULT 0 CHECK (agency_fee_approved_paise >= 0)`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS agency_fee_completed_paise BIGINT NOT NULL DEFAULT 0 CHECK (agency_fee_completed_paise >= 0)`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS vendor_fee_approved_paise BIGINT NOT NULL DEFAULT 0 CHECK (vendor_fee_approved_paise >= 0)`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS vendor_fee_completed_paise BIGINT NOT NULL DEFAULT 0 CHECK (vendor_fee_completed_paise >= 0)`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS issue TEXT`,
      `ALTER TABLE mass_funds ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'in' CHECK (kind IN ('in','refund'))`,
      `CREATE TABLE IF NOT EXISTS mass_vendor_payments (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL REFERENCES mass_campaigns(id),
        vendor_id TEXT NOT NULL REFERENCES mass_vendors(id),
        amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
        invoice_no TEXT NOT NULL,
        bank_ref TEXT NOT NULL,
        recorded_by TEXT NOT NULL,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (campaign_id, bank_ref),
        UNIQUE (vendor_id, invoice_no)
      )`,
    ],
  },
  {
    // Tidies creators imported from sheets who haven't joined: misspelt or combined cities, a state, language or gender typed as
    // the city, and names in "fancy fonts". Same rules as lib/net/tidy.js. Matches exact old values only, so it is safe to repeat.
    version: 16,
    statements: [
      `UPDATE creators c SET city = m.city, state = COALESCE(NULLIF(c.state, ''), m.state), language = COALESCE(NULLIF(c.language, ''), m.language), gender = COALESCE(NULLIF(c.gender, ''), m.gender)
        FROM (VALUES
          ('Agra,Delhi', 'Agra, Delhi', NULL, NULL, NULL), ('Ahemedabad', 'Ahmedabad', NULL, NULL, NULL), ('Amritsar/Chandigarh', 'Amritsar, Chandigarh', NULL, NULL, NULL),
          ('Ap', NULL, 'Andhra Pradesh', NULL, NULL), ('Bangalore & Mangalore', 'Bengaluru, Mangaluru', NULL, NULL, NULL),
          ('Bangalore / Hassan (Karnataka)', 'Bengaluru, Hassan', 'Karnataka', NULL, NULL), ('Bangalore / Thrissur', 'Bengaluru, Thrissur', NULL, NULL, NULL),
          ('Bangalore, Chennai', 'Bengaluru, Chennai', NULL, NULL, NULL), ('Bangalore/ Mumbai/ Hyd', 'Bengaluru, Mumbai, Hyderabad', NULL, NULL, NULL),
          ('Bengaluru/ Delhi', 'Bengaluru, Delhi', NULL, NULL, NULL), ('Bhubaneswar/Kolkata', 'Bhubaneswar, Kolkata', NULL, NULL, NULL), ('Bombay / Delhi', 'Mumbai, Delhi', NULL, NULL, NULL),
          ('Bombay | Punjab', 'Mumbai', 'Punjab', NULL, NULL), ('Bundi || Chittorgarh', 'Bundi, Chittorgarh', NULL, NULL, NULL), ('California', NULL, 'California', NULL, NULL),
          ('Canada', NULL, NULL, NULL, NULL), ('Carolina', NULL, 'Carolina', NULL, NULL), ('Chandigarh / Delhi', 'Chandigarh, Delhi', NULL, NULL, NULL),
          ('Chandigarh / Mohali', 'Chandigarh, Mohali', NULL, NULL, NULL), ('Chandigarh/ Delhi', 'Chandigarh, Delhi', NULL, NULL, NULL),
          ('Chandigarh/Delhi/Gurgaon', 'Chandigarh, Delhi, Gurugram', NULL, NULL, NULL), ('Chattisgarh', NULL, 'Chhattisgarh', NULL, NULL),
          ('Delhi / Chandigarh', 'Delhi, Chandigarh', NULL, NULL, NULL), ('Delhi / Mumbai', 'Delhi, Mumbai', NULL, NULL, NULL), ('Delhi /Lucknow', 'Delhi, Lucknow', NULL, NULL, NULL),
          ('Delhi /Mumbai', 'Delhi, Mumbai', NULL, NULL, NULL), ('Delhi Dwarka', 'Delhi', NULL, NULL, NULL), ('Delhi Ncr | Faridabad | Gurugram', 'Delhi, Faridabad, Gurugram', NULL, NULL, NULL),
          ('Delhi Noida Ncr', 'Delhi, Noida', NULL, NULL, NULL), ('Delhi | Bombay', 'Delhi, Mumbai', NULL, NULL, NULL), ('Delhi-Ncr', 'Delhi', NULL, NULL, NULL),
          ('Delhi/ Mumbai', 'Delhi, Mumbai', NULL, NULL, NULL), ('Delhi/Indirapuram, Ghaziabad ( Delhi Ncr)', 'Delhi, Ghaziabad', NULL, NULL, NULL), ('Delhi/Mumbai', 'Delhi, Mumbai', NULL, NULL, NULL),
          ('Dwarka', 'Delhi', NULL, NULL, NULL), ('Faridabad •Available Worldwide', 'Faridabad', NULL, NULL, NULL), ('Faridabad, Delhi/Ncr', 'Faridabad, Delhi', NULL, NULL, NULL),
          ('Female', NULL, NULL, NULL, 'Female'), ('Florida', NULL, 'Florida', NULL, NULL), ('Food & Travel Blogger', NULL, NULL, NULL, NULL), ('Globally', NULL, NULL, NULL, NULL),
          ('Goa', NULL, 'Goa', NULL, NULL), ('Gujarat, Surat', 'Surat', 'Gujarat', NULL, NULL), ('Gujrat', NULL, 'Gujarat', NULL, NULL), ('Gurgaon, Gwalior', 'Gurugram, Gwalior', NULL, NULL, NULL),
          ('Gurgoan', 'Gurugram', NULL, NULL, NULL), ('Hyd & Bangalore', 'Hyderabad, Bengaluru', NULL, NULL, NULL), ('Hydrabad', 'Hyderabad', NULL, NULL, NULL),
          ('Indiana', NULL, 'Indiana', NULL, NULL), ('Indore/ Raipur', 'Indore, Raipur', NULL, NULL, NULL), ('Jaipur / Mumbai', 'Jaipur, Mumbai', NULL, NULL, NULL),
          ('Jaipur(Primary),Delhi', 'Jaipur, Delhi', NULL, NULL, NULL), ('Jaipur, Delhi, Alwar, Up', 'Jaipur, Delhi, Alwar', 'Uttar Pradesh', NULL, NULL),
          ('Jaipur, Jodhupur, Delhi', 'Jaipur, Jodhpur, Delhi', NULL, NULL, NULL), ('Jaipur/ Delhi', 'Jaipur, Delhi', NULL, NULL, NULL), ('Jalander', 'Jalandhar', NULL, NULL, NULL),
          ('Jammu / Delhi', 'Jammu, Delhi', NULL, NULL, NULL), ('Jodhpur / Mumbai', 'Jodhpur, Mumbai', NULL, NULL, NULL), ('Kannad', NULL, NULL, 'Kannada', NULL),
          ('Kanpur, Uttarpradesh', 'Kanpur', 'Uttar Pradesh', NULL, NULL), ('Kerala (Bangalore)', 'Bengaluru', 'Kerala', NULL, NULL), ('Kerala-Kochi', 'Kochi', 'Kerala', NULL, NULL),
          ('Kolkata,Mumbai', 'Kolkata, Mumbai', NULL, NULL, NULL), ('Kolkata/Bengaluru', 'Kolkata, Bengaluru', NULL, NULL, NULL), ('Kolkota', 'Kolkata', NULL, NULL, NULL),
          ('Lucknow | Mumbai', 'Lucknow, Mumbai', NULL, NULL, NULL), ('Lucknow/ Delhi', 'Lucknow, Delhi', NULL, NULL, NULL), ('Ludhiana / Chandigarh', 'Ludhiana, Chandigarh', NULL, NULL, NULL),
          ('Mulund West', 'Mumbai', NULL, NULL, NULL), ('Mumai', 'Mumbai', NULL, NULL, NULL), ('Mumbai (Parel)', 'Mumbai', NULL, NULL, NULL), ('Mumbai / Delhi', 'Mumbai, Delhi', NULL, NULL, NULL),
          ('Mumbai / Jaipur', 'Mumbai, Jaipur', NULL, NULL, NULL), ('Mumbai | Nasik', 'Mumbai, Nashik', NULL, NULL, NULL), ('Mumbai/ New York', 'Mumbai, New York', NULL, NULL, NULL),
          ('New Delhi-Mumbai', 'Delhi, Mumbai', NULL, NULL, NULL), ('Noida Uttar Pradesh', 'Noida', NULL, NULL, NULL), ('Noida/Agra', 'Noida, Agra', NULL, NULL, NULL),
          ('Nyc', 'New York', NULL, NULL, NULL), ('Panipat / Noida', 'Panipat, Noida', NULL, NULL, NULL), ('Pondicherry', 'Puducherry', NULL, NULL, NULL),
          ('Pune & Mumbai', 'Pune, Mumbai', NULL, NULL, NULL), ('Pune / Mumbai', 'Pune, Mumbai', NULL, NULL, NULL), ('Pune,Mumbai', 'Pune, Mumbai', NULL, NULL, NULL),
          ('Pune/ Lucknow', 'Pune, Lucknow', NULL, NULL, NULL), ('Pune/Mumbai', 'Pune, Mumbai', NULL, NULL, NULL), ('Punjab/ Delhi', 'Delhi', 'Punjab', NULL, NULL),
          ('Rohini, New Delhi', 'Delhi', NULL, NULL, NULL), ('Satna M.P', 'Satna', NULL, NULL, NULL), ('Shahjahanpur, Up', 'Shahjahanpur', 'Uttar Pradesh', NULL, NULL),
          ('Shimla / Chandigarh', 'Shimla, Chandigarh', NULL, NULL, NULL), ('Shimla, H.P', 'Shimla', 'Himachal Pradesh', NULL, NULL), ('Surat | Ahmedabad', 'Surat, Ahmedabad', NULL, NULL, NULL),
          ('Surat | Gujarat', 'Surat', 'Gujarat', NULL, NULL), ('Telegu', NULL, NULL, 'Telugu', NULL), ('Up', NULL, 'Uttar Pradesh', NULL, NULL), ('Utah', NULL, 'Utah', NULL, NULL),
          ('Uttrakhand', NULL, 'Uttarakhand', NULL, NULL), ('Viskhapatnam', 'Visakhapatnam', NULL, NULL, NULL), ('Vizag & California', 'Visakhapatnam', 'California', NULL, NULL),
          ('West', NULL, NULL, NULL, NULL)
        ) AS m(old, city, state, language, gender)
        WHERE c.source = 'csv' AND c.city = m.old AND NOT EXISTS (SELECT 1 FROM creator_accounts a WHERE a.creator_id = c.id)`,
      `UPDATE creators SET name = normalize(name, NFKC) WHERE source = 'csv' AND name IS NOT NULL AND name <> normalize(name, NFKC)`,
    ],
  },
  {
    // Creator network: a creator's own opt-in on a mass campaign, and the link to their Connect profile. Additive only.
    version: 17,
    statements: [
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS network_at TIMESTAMPTZ`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS network_version TEXT`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS creator_id TEXT REFERENCES creators(id) ON DELETE SET NULL`,
      `CREATE INDEX IF NOT EXISTS idx_mass_creators_creator ON mass_creators(creator_id) WHERE creator_id IS NOT NULL`,
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS network_at TIMESTAMPTZ`,
      `CREATE INDEX IF NOT EXISTS idx_creators_network ON creators(network_at) WHERE network_at IS NOT NULL`,
    ],
  },
  {
    // 28-day account numbers (reach, views, profile visits) a creator shares by connecting their own Instagram. Additive only.
    version: 18,
    statements: [`ALTER TABLE creators ADD COLUMN IF NOT EXISTS insights JSONB`],
  },
  {
    // Post statistics per creator, daily follower readings for growth, and measured results for mass campaign posts. Additive only.
    version: 19,
    statements: [
      `ALTER TABLE creators ADD COLUMN IF NOT EXISTS metrics JSONB`,
      `CREATE TABLE IF NOT EXISTS creator_snapshots (
        creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
        day DATE NOT NULL,
        followers BIGINT,
        median_views BIGINT,
        PRIMARY KEY (creator_id, day)
      )`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS views BIGINT`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS likes BIGINT`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS comments BIGINT`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS disclosure TEXT`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS found_at TIMESTAMPTZ`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS measured_at TIMESTAMPTZ`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS measure_note TEXT`,
      `CREATE TABLE IF NOT EXISTS mass_post_metrics (
        id BIGSERIAL PRIMARY KEY,
        creator_id TEXT NOT NULL REFERENCES mass_creators(id) ON DELETE CASCADE,
        at TIMESTAMPTZ NOT NULL DEFAULT now(),
        source TEXT NOT NULL,
        views BIGINT,
        likes BIGINT,
        comments BIGINT,
        disclosure TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_mass_post_metrics ON mass_post_metrics(creator_id, at)`,
    ],
  },
  {
    // Insurer approval of drafts, two more registration answers. Additive only.
    version: 20,
    statements: [
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS needs_insurer INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS insurer_at TIMESTAMPTZ`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS insurer_ref TEXT`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS contact_by TEXT`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS audience_place TEXT`,
    ],
  },
  {
    // Campaigns for any market: a named step, a named outside approver, who qualifies, and the team's own questions. Additive only.
    version: 21,
    statements: [
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS step_name TEXT`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS step_gate INTEGER NOT NULL DEFAULT 1`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS approver_name TEXT`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS rules JSONB`,
      `ALTER TABLE mass_campaigns ADD COLUMN IF NOT EXISTS questions JSONB`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS answers JSONB`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS fit TEXT`,
      `ALTER TABLE mass_creators ADD COLUMN IF NOT EXISTS misses TEXT`,
    ],
  },
];
