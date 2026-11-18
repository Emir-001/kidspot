-- Admin moderation: audit trail of every moderator decision, and the reason
-- automatic moderation held a review back.

CREATE TABLE IF NOT EXISTS moderation_actions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- NULL for CLI actions (admin:grant) and after the admin's account is purged.
    admin_id    UUID REFERENCES users (id) ON DELETE SET NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('review', 'photo', 'venue', 'report', 'user')),
    target_id   UUID NOT NULL,
    action      TEXT NOT NULL,
    note        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS moderation_actions_target_idx
    ON moderation_actions (target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS moderation_actions_created_idx ON moderation_actions (created_at DESC);

-- 'link' | 'contact' (email/phone) | 'profanity'; NULL when not held by auto-moderation
-- (including reviews that were already pending before this migration).
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS moderation_reason TEXT
    CHECK (moderation_reason IN ('link', 'contact', 'profanity'));

CREATE INDEX IF NOT EXISTS reviews_pending_idx ON reviews (created_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS reports_target_idx ON reports (target_type, target_id);
