-- ============================================================
-- OCD: Solving on the site, automatic sync + AtCoder
-- ============================================================
-- Run this in Supabase Dashboard > SQL Editor. Safe to run more than once.
-- The app works without it: Codeforces solves still count, they are just not remembered.
-- Not needed when add_atcoder_and_rounds.sql has been run, which contains all of this.

-- ── 1. ATCODER ──────────────────────────────────────────────
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS atcoder_handle TEXT;

ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_platform_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_platform_check
  CHECK (platform IN ('Codeforces', 'LeetCode', 'AtCoder', 'YouTube', 'CSES'));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'scheduled_tasks') THEN
    ALTER TABLE public.scheduled_tasks DROP CONSTRAINT IF EXISTS scheduled_tasks_platform_check;
    ALTER TABLE public.scheduled_tasks ADD CONSTRAINT scheduled_tasks_platform_check
      CHECK (platform IN ('Codeforces', 'LeetCode', 'AtCoder', 'YouTube', 'CSES'));
  END IF;
END $$;

-- ── 2. SUBMISSIONS ──────────────────────────────────────────
-- What the extension reported and what the judges say. A verified row holds the
-- judge's verdict and time. An unverified one is only a claim: it completes no task, and
-- it is confirmed or deleted once AtCoder's public data is there.
CREATE TABLE IF NOT EXISTS public.judge_submissions (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  platform      TEXT NOT NULL CHECK (platform IN ('Codeforces', 'AtCoder')),
  -- "1800A" or "abc300/abc300_a"
  problem_id    TEXT NOT NULL CHECK (char_length(problem_id) BETWEEN 2 AND 100),
  submission_id TEXT NOT NULL CHECK (submission_id ~ '^[0-9]{1,18}$'),
  handle        TEXT NOT NULL CHECK (char_length(handle) BETWEEN 1 AND 100),
  verdict       TEXT NOT NULL CHECK (char_length(verdict) BETWEEN 1 AND 40),
  submitted_at  TIMESTAMPTZ NOT NULL,
  verified      BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Per student, so nobody can block somebody else by claiming their submission first
  CONSTRAINT unique_submission_per_user UNIQUE (user_id, platform, submission_id)
);

CREATE INDEX IF NOT EXISTS idx_judge_submissions_time ON public.judge_submissions (user_id, submitted_at);
CREATE INDEX IF NOT EXISTS idx_judge_submissions_unverified ON public.judge_submissions (user_id) WHERE NOT verified;

-- ── 3. ACCESS: server only ──────────────────────────────────
-- RLS on with no policies: the browser cannot touch this table at all, so nobody can
-- write their own results.
ALTER TABLE public.judge_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.judge_submissions FROM anon, authenticated;
GRANT  ALL ON public.judge_submissions TO service_role;
