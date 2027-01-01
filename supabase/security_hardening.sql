-- ============================================================
-- OCD: Security hardening
-- ============================================================
-- Run this in Supabase Dashboard > SQL Editor, AFTER the matching app version
-- is deployed and SUPABASE_SERVICE_ROLE_KEY is set on the server.
-- It is safe to run more than once.
--
-- What it closes:
--   1. A student could change their own role / approval_status and become admin.
--   2. Anyone on the internet, even signed out, could read every student's
--      email, phone and roll number. Approved members still see them in the app.
--   3. Anyone could rewrite ratings and streaks, mark their own tasks as solved,
--      schedule questions for a whole year, or add any student as their mentee.
--   4. An approved student could change their own year, roll number, name and
--      branch, and so get into the contests and rankings of another year.
--   5. Accounts that are waiting or deactivated could still ask for mentors,
--      accept mentees and read the tasks of their mentees.
--
-- supabase/check_security.sql shows whether all of this is in place.
--
-- NOTE: it first removes EVERY existing policy on the six tables below, because
-- a single forgotten permissive policy would keep a hole open. If you added your
-- own policies to these tables in the dashboard, add them again afterwards.
-- Each removed policy is listed in the output.

BEGIN;

-- ── 0. Start from a clean slate ─────────────────────────────
DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('users', 'user_stats', 'tasks', 'scheduled_tasks', 'mentorships', 'mentorship_requests')
  LOOP
    RAISE NOTICE 'Removing policy "%" on %', p.policyname, p.tablename;
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

ALTER TABLE public.users               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_stats          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_tasks     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentorships         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentorship_requests ENABLE ROW LEVEL SECURITY;

-- Signed-out visitors never need these tables.
REVOKE ALL ON public.users, public.user_stats, public.tasks, public.scheduled_tasks,
              public.mentorships, public.mentorship_requests FROM anon;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin');
$$;

-- Not waiting for approval and not deactivated. Admins need no approval.
CREATE OR REPLACE FUNCTION public.is_active_member(p_id UUID)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE id = p_id AND (approval_status = 'approved' OR role = 'admin'));
$$;
REVOKE ALL ON FUNCTION public.is_active_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_member(UUID) TO authenticated, service_role;

-- ── 1. USERS: own row and admins only ───────────────────────
-- Everything that shows other people goes through the server, which only
-- answers approved members.
CREATE POLICY "Users can view own profile"   ON public.users FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Admins can view all users"    ON public.users FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Users can insert own profile" ON public.users FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.users FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "Admins can update all users"  ON public.users FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Row policies cannot protect single columns, so this trigger does.
-- It must stay SECURITY INVOKER: current_user is how it tells a browser session
-- from the server, the SQL editor and the signup trigger.
CREATE OR REPLACE FUNCTION public.protect_user_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'user';
    NEW.approval_status := 'pending';
    NEW.email := COALESCE(auth.jwt() ->> 'email', NEW.email);
  ELSE
    NEW.id := OLD.id;
    NEW.role := OLD.role;
    NEW.approval_status := OLD.approval_status;
    NEW.email := OLD.email;
    NEW.created_at := OLD.created_at;
    -- An admin has checked these. What is still empty can be filled in once:
    -- somebody can be approved before they have finished their profile.
    IF OLD.approval_status <> 'pending' THEN
      NEW.full_name := COALESCE(NULLIF(btrim(OLD.full_name), ''), NEW.full_name);
      NEW.year := COALESCE(NULLIF(btrim(OLD.year), ''), NEW.year);
      NEW.branch := COALESCE(NULLIF(btrim(OLD.branch), ''), NEW.branch);
      NEW.roll_number := COALESCE(NULLIF(btrim(OLD.roll_number), ''), NEW.roll_number);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_user_columns ON public.users;
CREATE TRIGGER protect_user_columns
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.protect_user_columns();

-- The signup trigger used to trust the role sent by the browser.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (
    id, role, approval_status, full_name, email, year, branch,
    contact_number, roll_number, cf_handle, lc_handle
  )
  VALUES (
    NEW.id,
    'user',
    'pending',
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      split_part(NEW.email, '@', 1)
    ),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'year', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'branch', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'contact_number', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'roll_number', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'cf_handle', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'lc_handle', '')
  )
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;
  RETURN NEW;
END;
$$;

-- ── 2. USER_STATS: written by the server only ───────────────
CREATE POLICY "Users can view own stats"    ON public.user_stats FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Admins can manage all stats" ON public.user_stats FOR ALL    TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── 3. TASKS: read your own; the server creates and completes ─
CREATE POLICY "Students can view own tasks"     ON public.tasks FOR SELECT TO authenticated USING (assigned_to = auth.uid());
CREATE POLICY "Mentors can view assigned tasks" ON public.tasks FOR SELECT TO authenticated USING (
  assigned_by = auth.uid() AND public.is_active_member(auth.uid())
);
CREATE POLICY "Mentors can view mentee tasks"   ON public.tasks FOR SELECT TO authenticated USING (
  public.is_active_member(auth.uid())
  AND EXISTS (SELECT 1 FROM public.mentorships m WHERE m.mentor_id = auth.uid() AND m.mentee_id = tasks.assigned_to)
);
CREATE POLICY "Admins can view all tasks"       ON public.tasks FOR SELECT TO authenticated USING (public.is_admin());

-- ── 4. SCHEDULED_TASKS: server only ─────────────────────────
-- RLS is on with no student policy: anyone could otherwise schedule a question
-- for every student, or read upcoming questions early.
CREATE POLICY "Admins can view scheduled tasks" ON public.scheduled_tasks FOR SELECT TO authenticated USING (public.is_admin());

-- ── 5. MENTORSHIPS: only after the student asked for it ─────
CREATE POLICY "Members can view own mentorships" ON public.mentorships FOR SELECT TO authenticated
  USING (mentor_id = auth.uid() OR mentee_id = auth.uid() OR public.is_admin());
CREATE POLICY "Mentors can accept requested mentorships" ON public.mentorships FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      mentor_id = auth.uid()
      AND mentee_id <> auth.uid()
      AND public.is_active_member(mentor_id)
      AND public.is_active_member(mentee_id)
      AND EXISTS (
        SELECT 1 FROM public.mentorship_requests r
        WHERE r.mentor_id = auth.uid() AND r.mentee_id = mentorships.mentee_id AND r.status IN ('pending', 'approved')
      )
    )
  );
CREATE POLICY "Mentors can remove own mentorships" ON public.mentorships FOR DELETE TO authenticated
  USING (mentor_id = auth.uid() OR public.is_admin());

-- ── 6. MENTORSHIP_REQUESTS ──────────────────────────────────
CREATE POLICY "Members can view own requests" ON public.mentorship_requests FOR SELECT TO authenticated
  USING (mentor_id = auth.uid() OR mentee_id = auth.uid() OR public.is_admin());
CREATE POLICY "Students can create requests" ON public.mentorship_requests FOR INSERT TO authenticated
  WITH CHECK (
    mentee_id = auth.uid() AND mentor_id <> auth.uid() AND status = 'pending'
    AND public.is_active_member(mentee_id) AND public.is_active_member(mentor_id)
  );
CREATE POLICY "Mentors can answer requests" ON public.mentorship_requests FOR UPDATE TO authenticated
  USING ((mentor_id = auth.uid() AND public.is_active_member(mentor_id)) OR public.is_admin())
  WITH CHECK (mentor_id = auth.uid() OR public.is_admin());
CREATE POLICY "Students can resubmit rejected requests" ON public.mentorship_requests FOR UPDATE TO authenticated
  USING (mentee_id = auth.uid() AND status = 'rejected') WITH CHECK (
    mentee_id = auth.uid() AND status = 'pending'
    AND public.is_active_member(mentee_id) AND public.is_active_member(mentor_id)
  );
CREATE POLICY "Members can delete own requests" ON public.mentorship_requests FOR DELETE TO authenticated
  USING (mentor_id = auth.uid() OR mentee_id = auth.uid() OR public.is_admin());

-- Only the status may change. Otherwise a mentor could point an existing request
-- at another student and "accept" someone who never asked.
REVOKE UPDATE ON public.mentorship_requests FROM authenticated;
GRANT UPDATE (status) ON public.mentorship_requests TO authenticated;

COMMIT;

-- ── Check who already has extra rights ──────────────────────
-- Nobody should be in this list that you did not put there yourself.
SELECT full_name, email, role, approval_status, created_at
FROM public.users
WHERE role <> 'user'
ORDER BY role, created_at;
