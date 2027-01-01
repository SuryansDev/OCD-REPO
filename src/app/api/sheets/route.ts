import { NextRequest, NextResponse } from 'next/server';
import { CP31_SHEET_LENGTH, isCp31Rating, parseSheetLink, sheetAudiencesClash } from '@/lib/cp31';
import { getDateOffsetIST, getTodayIST, stepDateString } from '@/lib/dateUtils';
import { getViewer, type Viewer } from '@/lib/server/viewer';
import { isMissingTable, rollOutSheets } from '@/lib/sheets';
import type { SheetSchedule } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const SELECT = '*, mentor:users!sheet_schedules_mentor_id_fkey(id, full_name)';
const MIGRATION_HINT = 'Sheets are not set up yet. Run supabase/add_sheets_and_reminders.sql in the Supabase SQL editor.';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const audienceLabel = (year: string | null) =>
  year === 'all' ? 'all students' : year ? `Year ${year}` : 'your cohort';

// Sheets are for admins and common mentors only.
const isStaff = ({ isAdmin, isCommonMentor }: Viewer) => isAdmin || isCommonMentor;
const STAFF_ONLY = 'Only admins and common mentors can schedule sheets.';

const canManage = ({ isAdmin, profile }: Viewer, sheet: SheetSchedule) =>
  isAdmin || sheet.mentor_id === profile.id || Boolean(sheet.target_year);

const describeRunning = (sheet: SheetSchedule, viewerId: string) => {
  const mine = sheet.mentor_id === viewerId;
  const owner = sheet.mentor?.full_name || 'someone else';
  const audience = sheet.target_year || mine ? audienceLabel(sheet.target_year) : 'their cohort';
  return `CP-31 ${sheet.rating} is already running for ${audience}, started by ${mine ? 'you' : owner}.`;
};

// GET /api/sheets — every running or paused sheet, so staff can see what is taken
export async function GET(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { viewer } = access;
  if (!isStaff(viewer)) return NextResponse.json({ sheets: [] });

  const { data, error } = await viewer.admin
    .from('sheet_schedules')
    .select(SELECT)
    .in('status', ['active', 'paused'])
    .order('rating', { ascending: true })
    .order('target_year', { ascending: true });
  if (error) return isMissingTable(error) ? NextResponse.json({ sheets: [], tableMissing: true }) : fail(error.message, 500);
  const sheets = (data as SheetSchedule[]).map((sheet) => ({ ...sheet, can_manage: canManage(viewer, sheet) }));
  return NextResponse.json({ sheets }, { headers: { 'Cache-Control': 'no-store' } });
}

// POST /api/sheets — start one or more ratings: { link?, ratings?, start_date?, target_year? }
export async function POST(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  if (!isStaff(access.viewer)) return fail(STAFF_ONLY, 403);
  const { profile, admin } = access.viewer;
  const body = (await request.json().catch(() => null)) || {};

  const picked: number[] = Array.isArray(body.ratings) ? body.ratings.map(Number) : [];
  const ratings = Array.from(new Set(picked.length ? picked : parseSheetLink(String(body.link || ''))?.ratings || []));
  if (ratings.length === 0) return fail('Pick at least one rating from 800 to 1900.', 400);
  if (!ratings.every(isCp31Rating)) return fail('CP-31 has ratings from 800 to 1900 in steps of 100.', 400);

  const today = getTodayIST();
  const startDate = body.start_date ? String(body.start_date) : today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || startDate < today || startDate > getDateOffsetIST(30) || stepDateString(startDate, 0) !== startDate) {
    return fail('The start date must be between today and 30 days from now.', 400);
  }

  const targetYear = body.target_year ? String(body.target_year) : null;
  if (targetYear) {
    if (!['1', '2', '3', '4', 'all'].includes(targetYear)) return fail('Unknown year.', 400);
  } else {
    const { count } = await admin
      .from('mentorships')
      .select('id', { count: 'exact', head: true })
      .eq('mentor_id', profile.id);
    if (!count) return fail('No mentees found. Add mentees to your cohort first.', 400);
  }

  const { data: active, error: activeError } = await admin
    .from('sheet_schedules')
    .select(SELECT)
    .in('rating', ratings)
    .in('status', ['active', 'paused']);
  if (activeError) return fail(isMissingTable(activeError) ? MIGRATION_HINT : activeError.message, 500);

  const started: number[] = [];
  const taken: string[] = [];
  for (const rating of ratings.sort((a, b) => a - b)) {
    const clash = (active as SheetSchedule[]).find(
      (s) => s.rating === rating && sheetAudiencesClash(s.target_year, targetYear)
    );
    if (clash) {
      taken.push(describeRunning(clash, profile.id));
      continue;
    }
    const { error } = await admin
      .from('sheet_schedules')
      .insert({ mentor_id: profile.id, sheet: 'CP31', rating, target_year: targetYear, start_date: startDate });
    if (!error) started.push(rating);
    // Someone else got there between the check above and this insert
    else if (error.code === '23505') taken.push(`CP-31 ${rating} was just started by someone else.`);
    else return fail(isMissingTable(error) ? MIGRATION_HINT : error.message, 500);
  }

  if (started.length === 0) {
    return fail(taken.join(' '), 409);
  }

  const rollout = startDate === today ? await rollOutSheets(admin) : null;
  if (rollout?.errors.length) console.error('[Sheets API] Rollout errors:', rollout.errors);

  const perDay = started.length === 1 ? '1 question a day' : `${started.length} questions a day, one from each`;
  return NextResponse.json({
    started,
    message:
      `CP-31 ${started.join(', ')} for ${audienceLabel(targetYear)}: ${perDay} for ${CP31_SHEET_LENGTH} days, ` +
      (startDate === today ? 'starting today.' : `starting ${startDate}.`) +
      (taken.length ? ` ${taken.join(' ')}` : ''),
  });
}

// PATCH /api/sheets — { id, action: 'pause' | 'resume' | 'cancel' }
export async function PATCH(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  if (!isStaff(access.viewer)) return fail(STAFF_ONLY, 403);
  const { admin } = access.viewer;
  const body = (await request.json().catch(() => null)) || {};

  const actions: Record<string, string> = { pause: 'paused', resume: 'active', cancel: 'cancelled' };
  const status = Object.hasOwn(actions, body.action) ? actions[body.action] : undefined;
  const id = Number(body.id);
  if (!status || !Number.isInteger(id)) return fail('id and a valid action are required', 400);

  const { data: sheet, error: findError } = await admin.from('sheet_schedules').select('*').eq('id', id).maybeSingle();
  if (findError) return fail(findError.message, 500);
  if (!sheet || !['active', 'paused'].includes(sheet.status)) return fail('This sheet is no longer running.', 404);
  if (!canManage(access.viewer, sheet)) return fail('Only an admin or whoever started this sheet can change it.', 403);

  const { error } = await admin
    .from('sheet_schedules')
    .update({ status })
    .eq('id', id)
    .in('status', ['active', 'paused']);
  if (error) return fail(error.message, 500);

  if (status === 'active') await rollOutSheets(admin);
  return NextResponse.json({ success: true });
}
