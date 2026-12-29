-- ============================================================
-- OCD: mentor availability + faster weekly leaderboard
-- ============================================================
-- Run this in Supabase Dashboard > SQL Editor. Safe to run more than once.
-- The app works without it; only the "Accepting requests" switch stays hidden.

-- Off: students see "Not accepting" instead of a request button.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS accepting_mentees BOOLEAN NOT NULL DEFAULT true;

-- The weekly board only reads the last two weeks of solved tasks.
CREATE INDEX IF NOT EXISTS idx_tasks_completed_at ON public.tasks (completed_at) WHERE status = 'Completed';
