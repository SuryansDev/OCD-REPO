-- ============================================================
-- OCD: add a student from outside the college
-- ============================================================
-- Put the details into the lines below, in the Supabase SQL Editor and not in this
-- file: what is committed can be read by everybody. The account is approved at once.

DO $$
DECLARE
  new_user_id UUID := gen_random_uuid();
  user_email  TEXT := lower(btrim('PUT-THE-EMAIL-HERE'));
  user_pwd    TEXT := 'PUT-A-PASSWORD-HERE';
  user_name   TEXT := 'PUT-THE-NAME-HERE';
  user_year   TEXT := '1'; -- '1' to '4', or 'Alumni'
BEGIN
  IF user_email NOT LIKE '%_@_%._%' OR user_pwd = 'PUT-A-PASSWORD-HERE' OR length(user_pwd) < 12
    OR user_name = 'PUT-THE-NAME-HERE' THEN
    RAISE EXCEPTION 'Nothing was changed. Put an email address, a password of at least 12 characters and a name into the lines at the top first.';
  END IF;

  -- 1. Insert into auth.users (Supabase Authentication)
  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    new_user_id,
    'authenticated',
    'authenticated',
    user_email,
    crypt(user_pwd, gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', user_name, 'year', user_year),
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

  -- 2. Insert into auth.identities (Required by Supabase for email login)
  INSERT INTO auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) VALUES (
    gen_random_uuid(),
    new_user_id,
    jsonb_build_object('sub', new_user_id::text, 'email', user_email),
    'email',
    new_user_id::text,
    now(),
    now(),
    now()
  );

  -- 3. Insert or update public.users (Application Profile)
  -- Setting approval_status = 'approved' and roll_number = 'EXTERNAL'
  -- so they directly access the dashboard without being blocked by onboarding or pending status
  INSERT INTO public.users (
    id,
    role,
    approval_status,
    full_name,
    email,
    year,
    branch,
    contact_number,
    roll_number,
    cf_handle,
    lc_handle,
    created_at
  ) VALUES (
    new_user_id,
    'user',
    'approved',
    user_name,
    user_email,
    user_year,
    'External',  -- Not of this college
    '',
    'EXTERNAL',  -- Avoids college roll number onboarding roadblock
    '',
    '',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    approval_status = 'approved',
    year = user_year,
    roll_number = 'EXTERNAL',
    branch = 'External',
    full_name = user_name;

  RAISE NOTICE 'User % created successfully with ID %', user_email, new_user_id;
END $$;
