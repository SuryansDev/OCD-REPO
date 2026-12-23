import { NextRequest, NextResponse } from 'next/server';
import { sendStreakReminders } from '@/lib/server/reminderJob';
import { isCronRequest } from '@/lib/server/viewer';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

// Runs every evening. Emails only the years an admin has switched on.
async function handle(request: NextRequest) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized: Invalid or missing CRON_SECRET' }, { status: 401 });
  }
  try {
    const result = await sendStreakReminders(createAdminSupabaseClient(), {
      budgetMs: 45_000,
      appUrl: process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin,
    });
    console.log(`[Reminders] ${result.message}`);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[Reminders] Error:', err);
    return NextResponse.json({ error: err?.message || 'Reminder job failed' }, { status: 500 });
  }
}

export { handle as GET, handle as POST };
