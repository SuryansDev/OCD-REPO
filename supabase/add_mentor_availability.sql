-- ============================================================
-- OCD: mentor availability, moving up a year + faster weekly leaderboard
-- ============================================================
-- Run this in Supabase Dashboard > SQL Editor. Safe to run more than once.
-- The app works without it; only the "Accepting requests" switch stays hidden, and
-- nobody is congratulated when an admin moves everybody up a year.

-- Off: students see "Not accepting" instead of a request button.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS accepting_mentees BOOLEAN NOT NULL DEFAULT true;

-- Set when an admin moves everybody up a year, until the student has seen the message.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS just_promoted BOOLEAN NOT NULL DEFAULT false;

-- The weekly board only reads the last two weeks of solved tasks.
CREATE INDEX IF NOT EXISTS idx_tasks_completed_at ON public.tasks (completed_at) WHERE status = 'Completed';
