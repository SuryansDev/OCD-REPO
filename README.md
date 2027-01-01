# Open Code Developers

Mentors assign competitive programming questions, students solve them on Codeforces and LeetCode, and the app verifies the solves, keeps streaks and ranks everyone.

Next.js 14 (App Router), TypeScript, Tailwind and Supabase. Hosted on Vercel.

## What it does

- **Assignments.** Mentors assign to their own mentees. Common mentors and admins can assign to a whole year. Questions can be scheduled up to 30 days ahead.
- **CP-31 sheets.** For admins and common mentors. Paste a CP-31 link in the assign form and pick ratings. Each rating hands out one of its 31 questions a day, in sheet order, until it runs out. Sheets can be paused, resumed or stopped. A rating that is running or paused can't be scheduled again by anyone, except for a different year.
- **Verification.** Codeforces and LeetCode solves are found through their public APIs. CSES and YouTube tasks are ticked off by the student.
- **Solve on the site.** `/solve` shows a Codeforces problem next to the editor of the [CF Side Editor](https://chromewebstore.google.com/detail/cf-side-editor/dklmgompoenpfjhajmccdgnljclmgmno) browser extension, which submits with the student's own login.
- **Automatic sync.** The extension reports an accepted submission, the server asks the judge about it, and the task is done. Nobody has to press "Sync Progress". It also works for problems solved on the judges' own pages.
- **Leaderboards.** Streak, this week, ratings, total solved and latest contests. The weekly board resets on Monday at 00:00 IST.
- **Streak reminder emails.** Sent in the evening to students whose streak ends at midnight. An admin switches them on per year in `/admin`. All years start off.

## Run it locally

```bash
npm install
npm run dev
```

Create `.env.local` first. **Use a separate Supabase project for development.** Opening the dashboard hands out due questions and updates streaks, so a local server connected to the production database changes real data.

| Variable | Needed | What it is |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public key, used by the browser |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Server-only key. It bypasses all access rules, so never expose it to the browser |
| `CRON_SECRET` | production | Any long random string. Protects the `/api/cron/*` routes |
| `NEXT_PUBLIC_APP_URL` | for emails | Public address, used for links in emails |
| `SMTP_USER`, `SMTP_PASS` | for emails | Mail account. For Gmail, use an [app password](https://support.google.com/accounts/answer/185833) |
| `SMTP_HOST`, `SMTP_PORT` | no | Default to `smtp.gmail.com` and `465` |
| `EMAIL_FROM` | no | Defaults to `OCD <SMTP_USER>` |

## Database

For a new project, run these files from `supabase/` in the Supabase SQL editor, in this order:

1. `schema.sql`
2. `leaderboard_schema.sql`
3. `google_auth_support.sql`
4. `migration_common_mentor_and_target_year.sql`
5. `fix_duplicate_tasks.sql`
6. `add_cses_tasks.sql`
7. `fix_mentorship_rls.sql`
8. `add_profile_sync_diagnostics.sql`
9. `add_sheets_and_reminders.sql`
10. `add_mentor_availability.sql`
11. `add_atcoder_and_submissions.sql`
12. `security_hardening.sql`

Then put the email and a password of at least 12 characters into `create_admin.sql` in the SQL editor and run it to create the first admin. It refuses to run with the placeholders. Never put them into the file in the repository.

**Always run `security_hardening.sql` last**, and again after an update that changes it. Older files with looser rules notice that it has been run and leave its rules alone: some stop with a message, the others skip that part. Deploy the app with `SUPABASE_SERVICE_ROLE_KEY` set before you run it.

`check_security.sql` only reads. It shows whether the database is in the safe state: every row has to say OK, and the last one lists who has extra rights.

For an existing project, run only the files it doesn't have yet, then `security_hardening.sql`. `add_atcoder_and_submissions.sql` touches no policies, so it doesn't need `security_hardening.sql` again, and it is safe to run twice. Until it has been run, Codeforces solves still complete their tasks.

AtCoder is built but not offered: nothing outside the contest calendar mentions it, and its links are refused. To offer it for questions and profiles, run `add_atcoder_and_submissions.sql`, set `NEXT_PUBLIC_ATCODER=on` and build again.

## Scheduled jobs

| Route | Vercel cron | GitHub Actions backup | Does |
| --- | --- | --- | --- |
| `/api/cron/sync` | 4:00 AM IST | 4:15 AM IST | Hands out due questions, verifies solves, updates streaks and ratings |
| `/api/cron/reminders` | 8:00 PM IST | 8:45 PM IST | Emails students whose streak is at risk, in the years switched on |

The routes take the secret only from a header: `Authorization: Bearer …`, `x-cron-secret` or `x-cron-key`. The backups need a `CRON_SECRET` repository secret, and `DEPLOYED_APP_URL` if the address differs from the default in `.github/workflows/`. Due questions are also handed out when anyone opens the dashboard, so a missed job delays nothing for long.

## Submission route

`POST /api/submissions`, for any member: checks one submission with the judge, stores it and completes matching tasks. The solve page and the extension call it.

## Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build and server |
| `npm test` | Unit tests for streaks, verification, sheets, the weekly board, reminders and submissions |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |

## Where things are

| Path | What |
| --- | --- |
| `src/app/api/` | Routes. Each one checks who is asking with `getViewer` |
| `src/components/dashboard/` | The dashboard. `useDashboard.ts` loads the data and holds the actions |
| `src/lib/verification.ts`, `solves.ts` | Finding solves and matching them to tasks |
| `src/lib/judge.ts`, `judgeFeed.ts` | Problem ids and links, and reading submissions from Codeforces and AtCoder Problems |
| `src/lib/submissions.ts`, `judgeSubmissions.ts` | Confirming what the extension reports |
| `src/components/solve/`, `src/lib/bridge/` | The solve page, and its messages to and from the extension |
| `src/lib/streaks.ts`, `weekly.ts` | Streak and weekly scoring rules |
| `src/lib/sheets.ts`, `cp31Data.ts` | Sheet rollout and the question list |
| `src/lib/syncEngine.ts` | The daily sync |
| `src/lib/server/` | Server-only code: access checks, mail, the reminder job |

## Rules worth knowing

- A task counts from its **solve time** on or after the day it was assigned, not from when it was synced.
- A problem solved before it was assigned completes the task but doesn't count on the weekly board.
- **Streak freezes** cover missed days by themselves. Everyone starts with one, every 7 days with a solve earn another, and at most 2 are kept. A frozen day keeps the streak but doesn't add to it. The rules are in `src/lib/streaks.ts`. Nothing is stored: freezes are worked out from the student's tasks.
- **A day with nothing assigned** keeps the streak without using a freeze. Any task still open that day counts as something to solve, old ones too.
- Streak emails skip students who have a freeze left or nothing open.
- Dates are IST everywhere.
- LeetCode only shows a student's latest 20 accepted submissions. The app checks when the dashboard opens and once a day, so long gaps can miss a solve.
- **The judge decides, not the browser.** A report from the extension only says where to look. Verdicts and times always come from the judge.
- Only submissions from the handle in the profile count. The app trusts that handle: it doesn't check that the account belongs to the student.
- AtCoder's public data can be minutes late. Until then a reported submission is unconfirmed and completes no task. One that is still missing after a day is deleted.
