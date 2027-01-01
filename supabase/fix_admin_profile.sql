-- If your admin account exists in auth.users but is missing from public.users,
-- put its email into the line below, in the Supabase SQL Editor, and run this to link them.

DO $$
DECLARE
  admin_email TEXT := lower(btrim('PUT-THE-EMAIL-HERE'));
BEGIN
  INSERT INTO public.users (id, role, approval_status, full_name, email, year, branch, contact_number, roll_number, cf_handle, lc_handle)
  SELECT id, 'admin', 'approved', 'System Admin', email, '', '', '', '', '', ''
  FROM auth.users
  WHERE lower(email) = admin_email
  ON CONFLICT (id) DO UPDATE SET
    role = 'admin',
    approval_status = 'approved';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nothing was changed. There is no account with the email "%".', admin_email;
  END IF;
END $$;
