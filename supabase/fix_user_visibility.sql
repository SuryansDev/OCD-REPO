-- security_hardening.sql has stricter rules. Without this check, this older file would undo them.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'protect_user_columns') THEN
    RAISE EXCEPTION 'Nothing was changed. This database has security_hardening.sql, and this older file would undo a part of it. You do not need it.';
  END IF;
END $$;

-- Drop the restrictive policies
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can view own profile" ON public.users;
DROP POLICY IF EXISTS "Mentors can view mentee profiles" ON public.users;

-- Allow all authenticated users to see the user directory so they can request mentees
CREATE POLICY "Anyone can view user profiles" ON public.users FOR SELECT USING (true);
