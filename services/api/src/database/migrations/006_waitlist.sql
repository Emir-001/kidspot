-- Pre-launch waitlist collected by the website.
-- `consent` must be TRUE: rows only exist with explicit KVKK/GDPR consent.

CREATE TABLE IF NOT EXISTS waitlist (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email      CITEXT NOT NULL UNIQUE CHECK (char_length(email) <= 254),
    city       VARCHAR(100),
    locale     VARCHAR(10),
    consent    BOOLEAN NOT NULL CHECK (consent = TRUE),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
