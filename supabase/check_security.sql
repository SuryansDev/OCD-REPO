-- ============================================================
-- OCD: is this database in the safe state?
-- ============================================================
-- Only reads. Run it in Supabase Dashboard > SQL Editor, for example after running any
-- other file. Every row should say OK. If one does not, do what it says.

WITH
app_tables(name) AS (
  VALUES ('users'), ('user_stats'), ('tasks'), ('scheduled_tasks'), ('mentorships'), ('mentorship_requests')
),
-- The browser has no business in these at all
server_tables(name) AS (
  VALUES ('sheet_schedules'), ('email_settings'), ('email_log'), ('judge_submissions'), ('rounds'), ('round_problems'),
         ('round_participants'), ('round_handles'), ('round_events'), ('round_notices'), ('round_results'), ('solved_problems')
),
-- Every rule that security_hardening.sql makes
wanted(tab, rule) AS (
  VALUES
    ('users', 'Users can view own profile'), ('users', 'Admins can view all users'), ('users', 'Users can insert own profile'),
    ('users', 'Users can update own profile'), ('users', 'Admins can update all users'),
    ('user_stats', 'Users can view own stats'), ('user_stats', 'Admins can manage all stats'),
    ('tasks', 'Students can view own tasks'), ('tasks', 'Mentors can view assigned tasks'), ('tasks', 'Mentors can view mentee tasks'),
    ('tasks', 'Admins can view all tasks'), ('scheduled_tasks', 'Admins can view scheduled tasks'),
    ('mentorships', 'Members can view own mentorships'), ('mentorships', 'Mentors can accept requested mentorships'),
    ('mentorships', 'Mentors can remove own mentorships'),
    ('mentorship_requests', 'Members can view own requests'), ('mentorship_requests', 'Students can create requests'),
    ('mentorship_requests', 'Mentors can answer requests'), ('mentorship_requests', 'Students can resubmit rejected requests'),
    ('mentorship_requests', 'Members can delete own requests')
),
rules AS (
  SELECT p.tablename::text AS tab, p.policyname::text AS rule, p.roles::text AS roles, COALESCE(p.qual, '') || ' ' || COALESCE(p.with_check, '') AS condition
  FROM pg_policies p WHERE p.schemaname = 'public'
),
present AS (
  SELECT c.oid, c.relname::text AS name, c.relrowsecurity AS protected
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
),
code AS (
  SELECT p.proname::text AS name, p.prosrc AS body FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
),
checks(nr, what, problem, todo) AS (
  SELECT 1, 'Every table has row level security',
    (SELECT string_agg(name, ', ' ORDER BY name) FROM present WHERE NOT protected),
    'Run security_hardening.sql. A table it does not know needs: ALTER TABLE public.<name> ENABLE ROW LEVEL SECURITY;'
  UNION ALL
  SELECT 2, 'No rule is there that security_hardening.sql did not make',
    (SELECT string_agg(r.tab || ': ' || r.rule, ', ' ORDER BY r.tab, r.rule) FROM rules r
      WHERE NOT EXISTS (SELECT 1 FROM wanted w WHERE w.tab = r.tab AND w.rule = r.rule AND r.roles = '{authenticated}')),
    'Run security_hardening.sql. It removes them, except from tables it does not know.'
  UNION ALL
  SELECT 3, 'Every rule of security_hardening.sql is there',
    (SELECT string_agg(w.tab || ': ' || w.rule, ', ' ORDER BY w.tab, w.rule) FROM wanted w
      WHERE NOT EXISTS (SELECT 1 FROM rules r WHERE r.tab = w.tab AND r.rule = w.rule)),
    'Run security_hardening.sql.'
  UNION ALL
  SELECT 4, 'Signed-out visitors can read and change nothing',
    (SELECT string_agg(DISTINCT p.name, ', ') FROM present p JOIN (SELECT name FROM app_tables UNION SELECT name FROM server_tables) t ON t.name = p.name
      WHERE has_any_column_privilege('anon', p.oid, 'SELECT, INSERT, UPDATE') OR has_table_privilege('anon', p.oid, 'DELETE')),
    'Run security_hardening.sql, then the file that made the table.'
  UNION ALL
  SELECT 5, 'Browsers cannot reach the tables that only the server uses',
    (SELECT string_agg(DISTINCT p.name, ', ') FROM present p JOIN server_tables t ON t.name = p.name
      WHERE has_any_column_privilege('authenticated', p.oid, 'SELECT, INSERT, UPDATE') OR has_table_privilege('authenticated', p.oid, 'DELETE')),
    'Run the file that made the table again: add_sheets_and_reminders.sql or add_atcoder_and_submissions.sql.'
  UNION ALL
  SELECT 6, 'Nobody can change their own role or approval',
    CASE WHEN NOT EXISTS (
      SELECT 1 FROM pg_trigger t WHERE t.tgrelid = to_regclass('public.users') AND t.tgname = 'protect_user_columns' AND t.tgenabled IN ('O', 'A')
    ) OR NOT EXISTS (SELECT 1 FROM code WHERE name = 'protect_user_columns' AND body LIKE '%NEW.role := OLD.role%')
    THEN 'The trigger on users is missing or off' END,
    'Run security_hardening.sql now: students can make themselves admins.'
  UNION ALL
  SELECT 7, 'Approved students cannot change their year, roll number, name and branch',
    CASE WHEN NOT EXISTS (SELECT 1 FROM code WHERE name = 'protect_user_columns' AND body LIKE '%NEW.roll_number := COALESCE(%')
    THEN 'The trigger on users is from an older version' END,
    'Run the newest security_hardening.sql.'
  UNION ALL
  SELECT 8, 'Signing up never makes an admin',
    CASE WHEN NOT EXISTS (SELECT 1 FROM code WHERE name = 'handle_new_user') THEN 'The function handle_new_user is missing'
         WHEN EXISTS (SELECT 1 FROM code WHERE name = 'handle_new_user' AND body ~ '''role''') THEN 'The role is taken from what the browser sends' END,
    'Run security_hardening.sql now: anybody can sign up as an admin.'
  UNION ALL
  SELECT 9, 'Waiting and deactivated accounts cannot ask for mentors or accept mentees',
    (SELECT string_agg(rule, ', ' ORDER BY rule) FROM rules
      WHERE rule IN ('Students can create requests', 'Students can resubmit rejected requests', 'Mentors can accept requested mentorships', 'Mentors can answer requests')
        AND condition NOT LIKE '%is_active_member%'),
    'Run the newest security_hardening.sql.'
  UNION ALL
  SELECT 10, 'Requests cannot be pointed at somebody else',
    CASE WHEN to_regclass('public.mentorship_requests') IS NOT NULL
      AND has_column_privilege('authenticated', to_regclass('public.mentorship_requests'), 'mentee_id', 'UPDATE') THEN 'mentee_id can be changed' END,
    'Run security_hardening.sql.'
  UNION ALL
  SELECT 11, 'Students can be congratulated on a new year',
    CASE WHEN NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('public.users') AND attname = 'just_promoted' AND NOT attisdropped)
    THEN 'The column just_promoted is missing. This is not about security' END,
    'Run add_mentor_availability.sql.'
)
SELECT nr, what, CASE WHEN problem IS NULL THEN 'OK' ELSE 'NOT OK' END AS state, COALESCE(problem, '') AS problem,
       CASE WHEN problem IS NULL THEN '' ELSE todo END AS todo
FROM checks
UNION ALL
-- Not right or wrong by itself: nobody should be here that you did not put there yourself
SELECT 12, 'Who has extra rights', 'LOOK',
       COALESCE((SELECT string_agg(full_name || ' <' || email || '> ' || role, ', ' ORDER BY role, email) FROM public.users WHERE role <> 'user'), 'nobody'),
       'Somebody you do not know? UPDATE public.users SET role = ''user'' WHERE email = ''...'';'
ORDER BY nr;
