'use client';

import {
  memo,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { prefersReducedMotion } from '@/components/motion/useReducedMotion';
import { formatShortDateLabel, type HeatmapDay, type HeatmapGridResult } from '@/lib/profileAnalytics';
import { KEPT_BY, type KeptBy } from '@/lib/streaks';
import styles from './streak.module.css';

export type ActivitySource = 'ocd' | 'combined';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The year is drawn as two halves: 6 months shows the newer one, and phones stack them. */
const HALF = 26;
/** In place of a weekday: the bar with the total of the week. */
const WEEK_TOTAL = 7;

const WEEKDAY_MARKS = [1, 3, 5].map((day) => (
  <span key={day} style={{ gridRow: day + 2 }}>
    {WEEKDAYS[day][0]}
    <span className="hidden sm:inline">{WEEKDAYS[day].slice(1)}</span>
  </span>
));

const sum = (days: HeatmapDay[]) => days.reduce((total, day) => total + day.count, 0);
const share = (value: number, max: number) => ({ '--share': max ? value / max : 0 }) as CSSProperties;

interface WeekProps {
  days: HeatmapDay[];
  index: number;
  month?: string;
  /** Only where the halves are stacked: the name of the month that the second one starts in. */
  stackedMonth?: string;
  /** Changes with the range, so the month names fade in again instead of being zoomed. */
  range: number;
  /** 0 to 1, against the busiest week. */
  total: number;
}

const Week = memo(function Week({ days, index, month, stackedMonth, range, total }: WeekProps) {
  return (
    <div data-week={index} className={styles.week} style={{ '--w': Math.max(0, index - HALF) } as CSSProperties}>
      <span className={styles.month}>
        {(month || stackedMonth) && (
          <span key={range} className={month ? undefined : styles.phoneOnly}>
            {month || stackedMonth}
          </span>
        )}
      </span>
      {days.map((day, i) => (
        <span
          key={day.date}
          data-date={day.date}
          data-level={day.isFuture ? undefined : day.level}
          className={`${styles.day} ${day.isToday ? styles.today : ''}`}
          style={{ '--d': i } as CSSProperties}
        />
      ))}
      <span className={styles.weekTotal} style={share(total, 1)}>
        <span />
      </span>
    </div>
  );
});

/** Its rows continue the rows of the calendar. */
function WeekdayTotals({ weeks, unit, active }: { weeks: HeatmapDay[][]; unit: string; active?: number }) {
  const totals = useMemo(() => WEEKDAYS.map((_, i) => sum(weeks.map((week) => week[i]))), [weeks]);
  const max = Math.max(...totals);
  return (
    <>
      <p className={styles.byWeekdayTitle}>{unit} by weekday</p>
      <dl>
        {totals.map((total, i) => (
          <div key={i} data-active={i === active || undefined} className={styles.weekdayRow} style={share(total, max)}>
            <dt>{WEEKDAYS[i]}</dt>
            <dd aria-hidden="true" className={styles.track}>
              <span />
            </dd>
            <dd className={total > 0 && total === max ? styles.top : undefined}>{total}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

interface ActivityCalendarProps {
  /** The last 52 weeks, used for the weeks that are out of sight. */
  year: HeatmapGridResult;
  /** The weeks on show. Levels and totals come from these. */
  shown: HeatmapGridResult;
  source: ActivitySource;
  /** Days without a solve that did not end the streak. */
  keptDays: Record<string, KeptBy>;
}

/** A day (0 to 6) or the total of a week (WEEK_TOTAL). */
interface Spot {
  week: number;
  day: number;
}

export default function ActivityCalendar({ year, shown, source, keptDays }: ActivityCalendarProps) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const byWeekdayRef = useRef<HTMLDivElement>(null);
  const lastPlace = useRef<{ range: number; x: number; y: number; width: number } | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);

  const range = shown.weeks.length;
  const hidden = year.weeks.length - range;
  const weeks = useMemo(
    () => year.weeks.map((week, i) => (i < hidden ? week : shown.weeks[i - hidden])),
    [year, shown, hidden]
  );
  const totals = useMemo(() => weeks.map(sum), [weeks]);
  const busiestWeek = Math.max(...totals.slice(hidden));
  const months = useMemo(() => {
    const labels = new Map(shown.monthLabels.map((m) => [m.weekIndex + hidden, m.label]));
    // The name of a month that is nearly over would touch the next one
    if (labels.has(hidden + 2)) labels.delete(hidden);
    return labels;
  }, [shown, hidden]);
  const stackedMonth =
    months.has(HALF + 1) || months.has(HALF + 2) ? undefined : formatShortDateLabel(weeks[HALF][0].date).slice(0, 3);

  const today = weeks[weeks.length - 1].findIndex((day) => day.isToday);
  const lastIndex = (weeks.length - 1) * 7 + today;

  // Changing the range zooms the whole calendar from where the newer half was to where it is now
  useLayoutEffect(() => {
    const strip = stripRef.current;
    const first = strip?.children[HALF] as HTMLElement | undefined;
    const last = strip?.lastElementChild as HTMLElement | undefined;
    const firstDay = first?.children[1] as HTMLElement | undefined;
    if (!strip || !first || !last || !firstDay) return;
    const x = first.offsetLeft;
    const y = first.offsetTop + firstDay.offsetTop;
    const width = last.offsetLeft + last.offsetWidth - x;
    const from = lastPlace.current;
    const place = { range, x: strip.offsetLeft + x, y: strip.offsetTop + y, width };
    lastPlace.current = place;
    if (!from || from.range === range || !width || prefersReducedMotion()) return;
    const scale = from.width / width;
    const dx = from.x - strip.offsetLeft - scale * x;
    const dy = from.y - strip.offsetTop - scale * y;
    const timing = { duration: 450, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
    strip.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: 'none' }], timing);
    byWeekdayRef.current?.animate([{ opacity: 0, transform: 'translateX(16px)' }, { opacity: 1, transform: 'none' }], timing);
  }, [range]);

  useLayoutEffect(() => setSpot(null), [range, source]);

  // Put the ring and the tooltip at the day
  useLayoutEffect(() => {
    const field = fieldRef.current;
    const cursor = cursorRef.current;
    const tip = tipRef.current;
    const target = spot && stripRef.current?.children[spot.week]?.children[spot.day + 1];
    if (!field || !cursor || !tip || !target) return;
    const frame = field.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const x = box.left - frame.left;
    const y = box.top - frame.top;
    cursor.style.transform = `translate(${x}px, ${y}px)`;
    cursor.style.width = `${box.width}px`;
    cursor.style.height = `${box.height}px`;
    const left = Math.min(Math.max(0, x + box.width / 2 - tip.offsetWidth / 2), field.offsetWidth - tip.offsetWidth);
    tip.style.transform = `translate(${left}px, ${y - tip.offsetHeight - 9}px)`;
  }, [spot]);

  const pickAt = (event: PointerEvent) => {
    // A finger keeps its first target while it moves, so look up what is under it
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const column = under?.closest<HTMLElement>('[data-week]');
    if (!column) return;
    const top = column.children[1].getBoundingClientRect().top;
    const next = column.children[2].getBoundingClientRect().top;
    const hasTotal = (column.lastElementChild as HTMLElement).offsetHeight > 0;
    const day = Math.min(Math.floor((event.clientY - top) / (next - top)), hasTotal ? WEEK_TOTAL : 6);
    const week = Number(column.dataset.week);
    if (day < 0 || (day < WEEK_TOTAL && week * 7 + day > lastIndex)) return;
    const at = { week, day };
    setSpot((now) => (now?.week === at.week && now.day === at.day ? now : at));
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const at = spot ? Math.min(spot.week * 7 + spot.day, lastIndex) : lastIndex;
    const moves: Record<string, number> = {
      ArrowLeft: at - 7,
      ArrowRight: at + 7,
      ArrowUp: at - 1,
      ArrowDown: at + 1,
      Home: hidden * 7,
      End: lastIndex,
    };
    if (event.key === 'Escape') setSpot(null);
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    if (to >= hidden * 7 && to <= lastIndex) setSpot({ week: Math.floor(to / 7), day: to % 7 });
  };

  const units = (n: number) => (source === 'combined' ? (n === 1 ? 'action' : 'actions') : n === 1 ? 'task' : 'tasks');
  const wholeWeek = spot?.day === WEEK_TOTAL;
  const days = spot ? (wholeWeek ? weeks[spot.week] : [weeks[spot.week][spot.day]]) : [];
  const count = sum(days);
  const ocd = days.reduce((total, day) => total + (day.ocdCount || 0), 0);
  const external = days.reduce((total, day) => total + (day.externalCount || 0), 0);
  const date = days.length ? formatShortDateLabel(days[0].date) : '';
  const keptBy = !wholeWeek && days.length > 0 ? keptDays[days[0].date] : undefined;
  const focusDay = spot && !wholeWeek ? spot.week * 7 + spot.day : lastIndex;
  const focused = weeks[Math.floor(focusDay / 7)][focusDay % 7];

  return (
    <div className={`${styles.calendar} ${styles[source]}`} data-range={range}>
      <div className={styles.frame}>
        <div key={range} className={styles.weekdays} aria-hidden="true">
          <div>
            {WEEKDAY_MARKS}
            {range > HALF && <span className={`${styles.weekTotalLabel} hidden sm:block`}>Week</span>}
          </div>
          {range > HALF && <div className={styles.phoneOnly}>{WEEKDAY_MARKS}</div>}
        </div>

        <div
          ref={fieldRef}
          role="slider"
          tabIndex={0}
          aria-label="Activity by day. The arrow keys move by a day or a week."
          aria-valuemin={hidden * 7}
          aria-valuemax={lastIndex}
          aria-valuenow={focusDay}
          aria-valuetext={`${formatShortDateLabel(focused.date)}: ${focused.count} ${units(focused.count)}${focused.isToday ? ' (today)' : ''}${keptDays[focused.date] ? `. ${KEPT_BY[keptDays[focused.date]]}` : ''}`}
          className={styles.field}
          onPointerDown={pickAt}
          onPointerMove={pickAt}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setSpot(null)}
          onPointerCancel={() => setSpot(null)}
          onFocus={() => setSpot((now) => now ?? { week: weeks.length - 1, day: today })}
          onBlur={() => setSpot(null)}
          onKeyDown={handleKeyDown}
        >
          <div className={styles.window}>
            <div ref={stripRef} className={styles.strip}>
              {weeks.map((week, i) => (
                <Week
                  key={week[0].date}
                  days={week}
                  index={i}
                  month={months.get(i)}
                  stackedMonth={i === HALF ? stackedMonth : undefined}
                  range={range}
                  total={busiestWeek && i >= hidden ? totals[i] / busiestWeek : 0}
                />
              ))}
            </div>
          </div>
          {spot && (
            <>
              <span ref={cursorRef} aria-hidden="true" className={styles.cursor} />
              <div ref={tipRef} aria-hidden="true" className={styles.tip}>
                <p className="text-[13px] font-semibold tabular-nums text-surface-900 dark:text-white">
                  {count} {units(count)}
                </p>
                <p>
                  {wholeWeek ? `Week of ${date}` : `${WEEKDAYS[spot.day]}, ${date}`}
                  {days[0].isToday && !wholeWeek && ' (today)'}
                </p>
                {keptBy && <p className="text-sky-700 dark:text-sky-300">{KEPT_BY[keptBy]}</p>}
              </div>
            </>
          )}
        </div>

        {range === HALF && (
          <div ref={byWeekdayRef} className={styles.byWeekday}>
            <WeekdayTotals weeks={shown.weeks} unit={source === 'combined' ? 'Actions' : 'Tasks'} active={spot?.day} />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-surface-500 dark:text-surface-400">
        <p className="min-h-[20px] leading-5 tabular-nums">
          {spot ? (
            <>
              <strong className="font-semibold text-surface-900 dark:text-white">{count}</strong>{' '}
              {source === 'combined'
                ? `total ${units(count)} (OCD: ${ocd}, LC/CF: ${external})`
                : `OCD ${units(count)} completed`}{' '}
              {wholeWeek ? 'in the week of' : 'on'}{' '}
              <span className="font-medium text-surface-700 dark:text-surface-200">{date}</span>
            </>
          ) : (
            'Hover or tap any square to inspect daily solves (IST)'
          )}
        </p>
        <div className="ml-auto flex items-center gap-4">
          <span className="inline-flex items-center gap-2">
            <span className={`${styles.swatch} ${styles.today}`} /> Today
          </span>
          <span className="inline-flex items-center gap-[3px]">
            <span className="mr-1">Less</span>
            {[0, 1, 2, 3, 4].map((level) => (
              <span key={level} data-level={level} className={styles.swatch} />
            ))}
            <span className="ml-1">More</span>
          </span>
        </div>
      </div>
    </div>
  );
}
