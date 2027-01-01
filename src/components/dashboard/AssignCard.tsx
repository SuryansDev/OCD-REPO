'use client';

import { useMemo, useRef, useState } from 'react';
import ScheduleCalendar from '@/components/ScheduleCalendar';
import { toast } from '@/components/Toast';
import { CP31_SHEET_LENGTH, parseSheetLink, sheetAudiencesClash } from '@/lib/cp31';
import { formatScheduledDateLabel, getDateOffsetIST, getTodayIST, stepDateString } from '@/lib/dateUtils';
import { formatProblemTitle, getTaskLink } from '@/lib/taskParser';
import type { MentorOption, ScheduledTask, SheetSchedule } from '@/lib/types';
import { Calendar, CalendarDays, Clock, ExternalLink, Loader2, Lock, PlusCircle, Users, Link as LinkIcon } from 'lucide-react';
import RunningSheets from './RunningSheets';
import SheetPicker from './SheetPicker';
import type { TaskGroup } from './taskGroups';

const SCHEDULE_DAYS = 30;
const QUICK_LABELS: Record<number, string> = {
  0: 'Today', 1: 'Tomorrow', 2: '+2d', 3: '+3d', 7: '1w (+7d)', 14: '2w (+14d)', 21: '3w (+21d)', 30: '1m (+30d)',
};

const formatDay = (dateIST: string) =>
  new Date(`${dateIST}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Mentors assign one question. Admins and common mentors can also start CP-31 sheets that hand out one a day. */
export default function AssignCard({
  viewerId, viewerYear, isStaff, isAdmin, menteeCount, menteeIds, users, scheduledTasks, cohortTasks, taskGroups, sheets,
  deletingScheduledIds, busySheetIds, onAssign, onStartSheets, onChangeSheet, onDeleteScheduled, onSelectGroup,
}: {
  viewerId?: string;
  viewerYear?: string | null;
  /** Admins and common mentors, who may assign to whole years and schedule sheets. */
  isStaff: boolean;
  isAdmin: boolean;
  menteeCount: number;
  menteeIds: ReadonlySet<string>;
  users: MentorOption[];
  scheduledTasks: ScheduledTask[];
  cohortTasks: any[];
  taskGroups: TaskGroup[];
  sheets: SheetSchedule[];
  deletingScheduledIds: ReadonlySet<number>;
  busySheetIds: ReadonlySet<number>;
  onAssign: (link: string, date: string, targetYear: string) => Promise<boolean>;
  onStartSheets: (link: string, ratings: number[], startDate: string, targetYear: string) => Promise<boolean>;
  onChangeSheet: (sheet: SheetSchedule, action: 'pause' | 'resume' | 'cancel') => void;
  onDeleteScheduled: (id: number) => void;
  onSelectGroup: (group: TaskGroup) => void;
}) {
  const [link, setLink] = useState('');
  const [ratings, setRatings] = useState<number[]>([]);
  const [date, setDate] = useState(getTodayIST);
  const [targetYear, setTargetYear] = useState('');
  const [busy, setBusy] = useState(false);
  const problemInputRef = useRef<HTMLInputElement>(null);

  const todayIST = getTodayIST();
  const maxScheduleDateIST = getDateOffsetIST(SCHEDULE_DAYS);
  const canAssign = isStaff || menteeCount > 0;

  const sheet = isStaff ? parseSheetLink(link) : null;
  const taken = sheets.filter((s) => sheetAudiencesClash(s.target_year, targetYear || null));
  const picked = ratings.filter((r) => !taken.some((s) => s.rating === r));

  const changeLink = (value: string) => {
    setLink(value);
    setRatings(parseSheetLink(value)?.ratings || []);
  };

  const monthDays = useMemo(
    () =>
      Array.from({ length: SCHEDULE_DAYS + 1 }, (_, i) => {
        const day = stepDateString(todayIST, i);
        return { date: day, label: i < 2 ? QUICK_LABELS[i] : formatScheduledDateLabel(day, todayIST) };
      }),
    [todayIST]
  );
  const quickChips = Object.entries(QUICK_LABELS).map(([offset, label]) => {
    const day = stepDateString(todayIST, Number(offset));
    return { date: day, label, fullLabel: formatScheduledDateLabel(day, todayIST) };
  });

  // Common mentors are students too: the list leaves them out, but they get the question of their year as well
  const students = isAdmin ? users : [...users, { year: viewerYear }];
  const yearCounts: Record<string, number> = { all: students.length };
  students.forEach((u) => {
    if (u.year) yearCounts[u.year] = (yearCounts[u.year] || 0) + 1;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link || !canAssign) return;
    if (!isStaff && parseSheetLink(link)) {
      toast.warning('Sheets Are Off Limits', 'Only admins and common mentors can schedule a sheet. You can still assign its questions one by one.');
      return;
    }
    if (!targetYear && menteeCount === 0) {
      toast.warning('Target Year Required', 'Please select a target year of students to assign questions to.');
      return;
    }

    // The page may have been open since yesterday
    const day = date < todayIST || date > maxScheduleDateIST ? todayIST : date;
    setBusy(true);
    const ok = sheet ? await onStartSheets(link, picked, day, targetYear) : await onAssign(link, day, targetYear);
    if (ok) {
      changeLink('');
      setDate(todayIST);
    }
    setBusy(false);
  };

  return (
      <div className="card p-6 border-brand-200 dark:border-brand-800/80 border-2 bg-brand-50/30 dark:bg-brand-950/20 flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-2">
        <div>
          <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100">Assign Questions</h3>
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
            {isStaff
              ? 'Paste a problem or video link for one question, or a CP-31 sheet link for one question every day.'
              : 'Paste a problem or video link to assign it today or on a later day.'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-brand-100 dark:bg-brand-950 text-brand-800 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shrink-0">
          <Clock className="w-3 h-3 text-brand-600 dark:text-brand-400" /> Auto-sync: Daily at 4:00 AM IST
        </span>
      </div>

      {!canAssign && (
        <p id="assign-locked" className="mt-2 flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-3 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
          <Lock aria-hidden="true" className="w-3.5 h-3.5 mt-px shrink-0" />
          You need at least one mentee to assign questions. This opens as soon as you accept a student&apos;s request.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4">
        <fieldset
          disabled={!canAssign || busy}
          aria-describedby={canAssign ? undefined : 'assign-locked'}
          className={`min-w-0 space-y-4 disabled:[&_*]:cursor-not-allowed ${canAssign ? '' : 'opacity-60'}`}
        >
          {/* Common Mentor / Admin Target Audience Selector */}
          {isStaff && (
            <div className="space-y-1.5 p-3 rounded-xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-purple-900 dark:text-purple-200 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" /> Target Audience (Common Mentor)
                </label>
                <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-950 px-2 py-0.5 rounded-full border border-purple-200 dark:border-purple-800">
                  Year-Wide Assignment
                </span>
              </div>
              <select
                value={targetYear}
                onChange={(e) => setTargetYear(e.target.value)}
                className="w-full text-xs border border-purple-200 dark:border-purple-800 rounded-lg px-2.5 py-2 bg-white dark:bg-surface-850 text-surface-800 dark:text-surface-100 font-medium focus:outline-purple-500 shadow-2xs"
              >
                <option value="">My Mentees Cohort ({menteeCount} mentees)</option>
                <option value="1">All 1st Year Students ({yearCounts['1'] || 0} students)</option>
                <option value="2">All 2nd Year Students ({yearCounts['2'] || 0} students)</option>
                <option value="3">All 3rd Year Students ({yearCounts['3'] || 0} students)</option>
                <option value="4">All 4th Year Students ({yearCounts['4'] || 0} students)</option>
                <option value="all">All Students Across All Years ({yearCounts.all || 0} students)</option>
              </select>
              <p className="text-[11px] text-purple-700 dark:text-purple-300">
                {targetYear
                  ? `Assigns to all approved students in ${targetYear === 'all' ? 'all years' : 'Year ' + targetYear} regardless of mentor-mentee mapping.`
                  : 'Default: Assigns to your personally accepted cohort mentees.'}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-surface-800 dark:text-surface-200 uppercase tracking-wider">{isStaff ? 'Problem, Video or CP-31 Sheet Link' : 'Problem or Video Link'}</label>
            <div className="relative">
              <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
              <input
                ref={problemInputRef}
                type="text"
                placeholder="LeetCode, Codeforces, CSES or YouTube link"
                value={link}
                onChange={(e) => changeLink(e.target.value)}
                className="input-field pl-10 bg-white dark:bg-surface-850"
                required
              />
            </div>
            {isStaff && !sheet && (
              <button
                type="button"
                onClick={() => changeLink('CP-31')}
                className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Schedule a CP-31 sheet instead
              </button>
            )}
          </div>

          {sheet && <SheetPicker selected={picked} taken={taken} viewerId={viewerId} onChange={setRatings} />}

          {/* Rollout Date Selector (Next 30 Days) */}
          <div className="space-y-2.5 bg-white/80 dark:bg-surface-850/80 p-3.5 rounded-xl border border-brand-100 dark:border-brand-900/60 shadow-2xs">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-surface-800 dark:text-surface-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" /> {sheet ? 'First Question On' : 'Rollout Schedule (Next 30 Days)'}
              </label>
              <div
                className="inline-flex items-center gap-1.5 text-xs font-mono font-medium px-2.5 py-1 rounded-lg bg-surface-100/90 dark:bg-surface-800/90 text-surface-700 dark:text-surface-300 border border-surface-200 dark:border-surface-700 select-none shadow-2xs"
                title="Selected rollout date (use dropdown or quick chips below to change)"
              >
                <Calendar className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
                <span>{date.split('-').reverse().join('/')}</span>
              </div>
            </div>

            {/* Bounded Dropdown Selector (Next 30 Days) */}
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-surface-600 dark:text-surface-400 shrink-0">Select Date:</label>
              <select
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full text-xs border border-surface-200 dark:border-surface-700 rounded-lg px-2.5 py-1.5 bg-white dark:bg-surface-850 font-mono text-surface-800 dark:text-surface-100 focus:outline-brand-500 shadow-2xs"
              >
                {monthDays.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.label} ({d.date.split('-').reverse().join('/')})
                  </option>
                ))}
              </select>
            </div>

            {/* Quick selection chips */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {quickChips.map((d) => {
                const isSelected = date === d.date;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setDate(d.date)}
                    className={`text-xs px-2.5 py-1 rounded-lg font-medium transition-all ${
                      isSelected
                        ? 'bg-brand-600 text-white shadow-xs font-bold'
                        : 'bg-white dark:bg-surface-800 hover:bg-brand-50 dark:hover:bg-surface-700 text-surface-700 dark:text-surface-300 border border-surface-200 dark:border-surface-700'
                    }`}
                    title={d.fullLabel}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>

            {/* Informational rollout helper */}
            <div className="text-[11px] text-surface-500 dark:text-surface-400 pt-1">
              {sheet ? (
                <span className="text-brand-700 dark:text-brand-300 font-semibold">
                  {picked.length === 0
                    ? 'Pick at least one rating above.'
                    : `${picked.length === 1 ? '1 question a day' : `${picked.length} questions a day, one from each rating,`} from ${formatDay(date)} to ${formatDay(stepDateString(date, CP31_SHEET_LENGTH - 1))}.`}
                </span>
              ) : date === todayIST ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  ⚡ Assigning for <strong>Today</strong> — will roll out immediately.
                </span>
              ) : (
                <span className="text-amber-800 dark:text-amber-400 font-medium flex items-center gap-1">
                  ⏰ Scheduled for <strong>{formatScheduledDateLabel(date, todayIST)}</strong> — will roll out automatically to all assigned students on that day, with the first visit or the 4:00 AM IST sync.
                </span>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || (Boolean(sheet) && picked.length === 0)}
            className="btn-primary w-full"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : sheet ? (
              <>
                <CalendarDays className="w-4 h-4" /> Schedule {picked.length > 1 ? `${picked.length} sheets` : 'sheet'} {picked.join(', ')}
              </>
            ) : date === todayIST ? (
              <>
                <PlusCircle className="w-4 h-4" /> Assign Task (Roll out now)
              </>
            ) : (
              <>
                <Calendar className="w-4 h-4" /> Schedule Question for {formatScheduledDateLabel(date, todayIST)}
              </>
            )}
          </button>
        </fieldset>
      </form>

      <RunningSheets
        sheets={sheets}
        todayIST={todayIST}
        viewerId={viewerId}
        busySheetIds={busySheetIds}
        onChange={onChangeSheet}
      />

      {/* 30-Day Rollout Calendar & Scheduled Questions View */}
      <div className="mt-6 pt-5 border-t border-brand-200 dark:border-brand-900/60">
        <ScheduleCalendar
          todayIST={todayIST}
          maxScheduleDateIST={maxScheduleDateIST}
          selectedDate={date}
          onSelectDate={(d) => setDate(d)}
          scheduledTasks={scheduledTasks}
          allCohortTasks={cohortTasks}
          allUsers={users}
          onDeleteScheduledTask={onDeleteScheduled}
          deletingScheduledIds={deletingScheduledIds}
          isCommonMentorOrAdmin={isStaff}
          isAdmin={isAdmin}
          menteeIds={menteeIds}
          currentUserId={viewerId}
          onQuickScheduleFocus={
            canAssign
              ? () => {
                  problemInputRef.current?.focus();
                  problemInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
              : undefined
          }
        />
      </div>

      {/* Recently Assigned Active Tasks */}
      <div className="mt-6 pt-5 border-t border-brand-100 dark:border-brand-900/60 flex-1 flex flex-col min-h-0">
        <h4 className="text-xs font-bold text-surface-900 dark:text-surface-100 uppercase tracking-wider mb-2.5">
          Recently Assigned (Last 6 Months)
        </h4>
        {taskGroups.length === 0 ? (
          <p className="text-xs text-surface-500 dark:text-surface-400">No tasks assigned yet.</p>
        ) : (
          <ul className="space-y-2 overflow-y-auto pr-2 max-h-64">
            {taskGroups.map(group => (
              <li
                key={group.key}
                onClick={() => onSelectGroup(group)}
                className="flex items-center justify-between text-sm p-3 rounded-lg bg-white dark:bg-surface-850 border border-brand-100 dark:border-brand-900/60 hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-sm cursor-pointer transition-all"
              >
                <div className="flex items-center gap-2">
                  {/* The whole row can be clicked. This is for the keyboard */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectGroup(group);
                    }}
                    className="text-left font-bold text-surface-900 dark:text-surface-100 focus-visible:outline-none focus-visible:underline underline-offset-2"
                  >
                    {formatProblemTitle(group.problem_slug_or_id, group.platform)}
                  </button>
                  <a
                    href={getTaskLink(group)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                    title="Open Problem Link"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-surface-500 dark:text-surface-400 bg-surface-50 dark:bg-surface-800 px-2 py-1 rounded">{group.platform}</span>
                  <div className="flex items-center gap-1 text-xs font-bold text-surface-400">
                    <span className="text-emerald-600 dark:text-emerald-400">{group.tasks.filter((t: any) => t.status === 'Completed').length}</span>
                    <span>/</span>
                    <span>{group.tasks.length}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
