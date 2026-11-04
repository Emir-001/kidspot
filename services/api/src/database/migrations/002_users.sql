-- Users, consent records and deletion requests.
-- `users.id` mirrors Supabase `auth.users.id`; Supabase owns credentials,
-- this table owns the product profile.

CREATE TABLE IF NOT EXISTS users (
    id                UUID PRIMARY KEY,
    email             CITEXT NOT NULL UNIQUE,
    display_name      VARCHAR(80),
    role              TEXT NOT NULL DEFAULT 'parent'
                      CHECK (role IN ('parent', 'venue_owner', 'admin')),
    locale            VARCHAR(10) NOT NULL DEFAULT 'en',
    birth_year        SMALLINT CHECK (birth_year BETWEEN 1900 AND 2100),
    age_verified      BOOLEAN NOT NULL DEFAULT FALSE,
    parental_consent  TEXT NOT NULL DEFAULT 'not_required'
                      CHECK (parental_consent IN ('not_required', 'pending', 'granted', 'revoked')),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS users_email_idx ON users (email);
CREATE INDEX IF NOT EXISTS users_active_idx ON users (id) WHERE deleted_at IS NULL;

-- Immutable audit trail for age gate / parental consent (COPPA, GDPR-K, KVKK).
CREATE TABLE IF NOT EXISTS consent_records (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    consent_type TEXT NOT NULL CHECK (consent_type IN ('terms', 'privacy', 'parental', 'marketing')),
    granted      BOOLEAN NOT NULL,
    policy_version VARCHAR(20) NOT NULL,
    ip_address   INET,
    user_agent   TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS consent_records_user_idx ON consent_records (user_id, created_at DESC);

-- GDPR Art. 17 requests are queued here and processed within 30 days.
CREATE TABLE IF NOT EXISTS deletion_requests (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    scheduled_for TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '30 days',
    processed_at TIMESTAMPTZ
);
