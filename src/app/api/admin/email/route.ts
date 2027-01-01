import { NextRequest, NextResponse } from 'next/server';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { REMINDER_YEARS, buildStreakEmail } from '@/lib/reminders';
import { createMailer, isMailerConfigured } from '@/lib/server/mailer';
import { getViewer } from '@/lib/server/viewer';
import { isMissingTable } from '@/lib/sheets';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function getAdmin(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access;
  return access.viewer.isAdmin ? access : { denied: fail('Admin only', 403) };
}

// GET /api/admin/email — reminder switches, one per year
export async function GET(request: NextRequest) {
  const access = await getAdmin(request);
  if ('denied' in access) return access.denied;
  const { admin } = access.viewer;

  const [settings, students] = await Promise.all([
    admin.from('email_settings').select('year, enabled'),
    fetchAllRows<{ year: string | null }>((from, to) =>
      admin.from('users').select('year').eq('approval_status', 'approved').neq('role', 'admin').order('id', { ascending: true }).range(from, to)
    ).catch((err) => {
      console.error('[Email settings] Could not count the students:', err.message);
      return [];
    }),
  ]);
  if (settings.error && !isMissingTable(settings.error)) return fail(settings.error.message, 500);

  return NextResponse.json({
    tableMissing: Boolean(settings.error),
    configured: isMailerConfigured(),
    years: REMINDER_YEARS.map((year) => ({
      year,
      enabled: Boolean(settings.data?.find((s: any) => s.year === year)?.enabled),
      students: students.filter((u) => String(u.year) === year).length,
    })),
  });
}

// PATCH /api/admin/email — { year, enabled }
export async function PATCH(request: NextRequest) {
  const access = await getAdmin(request);
  if ('denied' in access) return access.denied;
  const { admin, profile } = access.viewer;

  const { year, enabled } = await request.json().catch(() => ({}));
  if (!REMINDER_YEARS.includes(year) || typeof enabled !== 'boolean') return fail('year and enabled are required', 400);

  const { error } = await admin
    .from('email_settings')
    .upsert({ year, enabled, updated_by: profile.id, updated_at: new Date().toISOString() }, { onConflict: 'year' });
  if (error) {
    return fail(isMissingTable(error) ? 'Run supabase/add_sheets_and_reminders.sql first.' : error.message, 500);
  }
  return NextResponse.json({ year, enabled });
}

// POST /api/admin/email — send a sample reminder to the admin who asked for it, and nobody else
export async function POST(request: NextRequest) {
  const access = await getAdmin(request);
  if ('denied' in access) return access.denied;
  const { profile } = access.viewer;
  if (!isMailerConfigured()) return fail('Set SMTP_USER and SMTP_PASS on the server first.', 400);

  const mailer = createMailer();
  try {
    const mail = buildStreakEmail({
      name: profile.full_name,
      streak: 7,
      tasks: [{ platform: 'Codeforces', problem_slug_or_id: '1903A' }],
      appUrl: process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin,
    });
    await mailer.send({ to: profile.email, ...mail, subject: `[Test] ${mail.subject}` });
    return NextResponse.json({ message: `Test email sent to ${profile.email}.` });
  } catch (err: any) {
    return fail(`The mail server refused it: ${err?.message || 'unknown error'}`, 502);
  } finally {
    mailer.close();
  }
}
