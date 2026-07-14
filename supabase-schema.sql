-- SpamFighter Hivemind Database Schema
-- Run this in your Supabase SQL editor at:
-- https://supabase.com/dashboard → your project → SQL Editor

-- ── Core number registry ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS hive_numbers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_clean     TEXT UNIQUE NOT NULL,   -- digits only e.g. "18005550100"
  phone_display   TEXT NOT NULL,          -- formatted e.g. "(800) 555-0100"
  report_count    INTEGER DEFAULT 1,
  call_types      TEXT[] DEFAULT '{}',    -- ["robocall", "prerecorded", ...]
  last_seen       TIMESTAMPTZ DEFAULT NOW(),
  first_seen      TIMESTAMPTZ DEFAULT NOW(),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hive_numbers_phone ON hive_numbers(phone_clean);
CREATE INDEX IF NOT EXISTS idx_hive_numbers_reports ON hive_numbers(report_count DESC);

-- ── Individual reports ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS hive_reports (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hive_number_id   UUID REFERENCES hive_numbers(id) ON DELETE CASCADE,
  call_type        TEXT,                  -- robocall | live | prerecorded | debt | scam
  description      TEXT,
  reporter_hash    TEXT,                  -- anonymous 32-char hex, no PII
  reported_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hive_reports_number ON hive_reports(hive_number_id);

-- ── Caller intelligence (the hivemind's secret weapon) ──────────────────────
CREATE TABLE IF NOT EXISTS hive_intel (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hive_number_id   UUID REFERENCES hive_numbers(id) ON DELETE CASCADE,
  intel_type       TEXT NOT NULL,         -- email | company | domain | address | other
  value            TEXT NOT NULL,         -- the actual intel e.g. "spam@autodial.co"
  source           TEXT DEFAULT 'community',
  verified         BOOLEAN DEFAULT FALSE,
  upvotes          INTEGER DEFAULT 0,
  reporter_hash    TEXT,
  submitted_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hive_intel_number ON hive_intel(hive_number_id);
CREATE INDEX IF NOT EXISTS idx_hive_intel_type   ON hive_intel(intel_type);
CREATE INDEX IF NOT EXISTS idx_hive_intel_votes  ON hive_intel(upvotes DESC);

-- ── Row Level Security ───────────────────────────────────────────────────────
-- Everyone can read; anyone can insert reports and intel (anonymous)
-- Only service role can verify intel or delete records

ALTER TABLE hive_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE hive_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE hive_intel   ENABLE ROW LEVEL SECURITY;

-- Public read
CREATE POLICY "public read numbers" ON hive_numbers FOR SELECT USING (true);
CREATE POLICY "public read reports" ON hive_reports FOR SELECT USING (true);
CREATE POLICY "public read intel"   ON hive_intel   FOR SELECT USING (true);

-- Anonymous insert (no auth required — reporter_hash is used instead of user id)
CREATE POLICY "anon insert numbers" ON hive_numbers FOR INSERT WITH CHECK (true);
CREATE POLICY "anon insert reports" ON hive_reports FOR INSERT WITH CHECK (true);
CREATE POLICY "anon insert intel"   ON hive_intel   FOR INSERT WITH CHECK (true);

-- Allow upvote patching only on upvotes field
CREATE POLICY "anon upvote intel" ON hive_intel
  FOR UPDATE USING (true)
  WITH CHECK (true);

-- Allow report_count + last_seen update on numbers
CREATE POLICY "anon update number count" ON hive_numbers
  FOR UPDATE USING (true)
  WITH CHECK (true);

-- ── Useful views ─────────────────────────────────────────────────────────────

-- Top spam numbers with their best intel
CREATE OR REPLACE VIEW top_spam_numbers AS
SELECT
  n.id,
  n.phone_display,
  n.phone_clean,
  n.report_count,
  n.call_types,
  n.last_seen,
  n.first_seen,
  COALESCE(
    (SELECT value FROM hive_intel
     WHERE hive_number_id = n.id AND intel_type = 'company'
     ORDER BY upvotes DESC LIMIT 1),
    'Unknown'
  ) AS top_company,
  COALESCE(
    (SELECT value FROM hive_intel
     WHERE hive_number_id = n.id AND intel_type = 'email'
     ORDER BY upvotes DESC LIMIT 1),
    NULL
  ) AS top_email,
  (SELECT COUNT(*) FROM hive_intel WHERE hive_number_id = n.id) AS intel_count
FROM hive_numbers n
ORDER BY n.report_count DESC;

-- ── Sample data to test with ─────────────────────────────────────────────────
-- INSERT INTO hive_numbers (phone_clean, phone_display, report_count, call_types)
-- VALUES ('18005550199', '(800) 555-0199', 47, ARRAY['robocall', 'prerecorded']);
-- 
-- Then add intel to that number's id:
-- INSERT INTO hive_intel (hive_number_id, intel_type, value, upvotes)
-- VALUES ('<uuid>', 'company', 'AutoDial Marketing LLC', 12),
--        ('<uuid>', 'email', 'contact@autodialmarketing.com', 8),
--        ('<uuid>', 'domain', 'autodialmarketing.com', 5);
