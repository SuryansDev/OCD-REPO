-- ============================================================
-- OCD: CP-31 sheet schedules + email reminders
-- ============================================================
-- Run this in Supabase Dashboard > SQL Editor. Safe to run more than once.

-- ── 1. SHEET SCHEDULES ──────────────────────────────────────
-- One row = one rating of the sheet for one audience. Every day the server
-- assigns the question at next_index and moves on, until all 31 are used.
CREATE TABLE IF NOT EXISTS public.sheet_schedules (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mentor_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sheet             TEXT NOT NULL DEFAULT 'CP31' CHECK (sheet IN ('CP31')),
  rating            INT  NOT NULL CHECK (rating BETWEEN 800 AND 1900 AND rating % 100 = 0),
  -- '1'..'4', 'all', or NULL for the mentor's own cohort
  target_year       TEXT CHECK (target_year IN ('1', '2', '3', '4', 'all')),
  start_date        DATE NOT NULL,
  next_index        INT  NOT NULL DEFAULT 0 CHECK (next_index >= 0),
  last_rollout_date DATE,
  status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'cancelled')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sheet_schedules_status ON public.sheet_schedules (status, start_date);

-- The same rating cannot run twice at once for the same audience.
CREATE UNIQUE INDEX IF NOT EXISTS idx_sheet_schedules_unique_year
  ON public.sheet_schedules (sheet, rating, target_year)
  WHERE target_year IS NOT NULL AND status IN ('active', 'paused');
CREATE UNIQUE INDEX IF NOT EXISTS idx_sheet_schedules_unique_cohort
  ON public.sheet_schedules (sheet, rating, mentor_id)
  WHERE target_year IS NULL AND status IN ('active', 'paused');

-- Nor for audiences that share students: whoever starts a rating first holds it,
-- and it can only run a second time for a different year. The lock makes two
-- people pressing the button at the same moment take turns.
CREATE OR REPLACE FUNCTION public.prevent_overlapping_sheets()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('sheet_schedules'), NEW.rating);
  IF EXISTS (
    SELECT 1 FROM public.sheet_schedules s
    WHERE s.sheet = NEW.sheet AND s.rating = NEW.rating AND s.status IN ('active', 'paused')
      AND NOT COALESCE(
        s.target_year <> 'all' AND NEW.target_year <> 'all' AND s.target_year <> NEW.target_year,
        false
      )
  ) THEN
    RAISE EXCEPTION 'This sheet is already running' USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS prevent_overlapping_sheets ON public.sheet_schedules;
CREATE TRIGGER prevent_overlapping_sheets BEFORE INSERT ON public.sheet_schedules
  FOR EACH ROW EXECUTE FUNCTION public.prevent_overlapping_sheets();

-- ── 2. EMAIL REMINDERS (all off by default) ─────────────────
CREATE TABLE IF NOT EXISTS public.email_settings (
  year       TEXT PRIMARY KEY CHECK (year IN ('1', '2', '3', '4')),
  enabled    BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

INSERT INTO public.email_settings (year, enabled)
VALUES ('1', false), ('2', false), ('3', false), ('4', false)
ON CONFLICT (year) DO NOTHING;

-- One row per reminder sent, so nobody gets the same reminder twice in a day.
CREATE TABLE IF NOT EXISTS public.email_log (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  sent_on    DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT unique_email_per_day UNIQUE (user_id, kind, sent_on)
);

-- ── 3. ACCESS: server only ──────────────────────────────────
-- RLS on with no policies: the browser cannot touch these tables at all.
ALTER TABLE public.sheet_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_settings  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_log       ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sheet_schedules, public.email_settings, public.email_log FROM anon, authenticated;
GRANT  ALL ON public.sheet_schedules, public.email_settings, public.email_log TO service_role;
