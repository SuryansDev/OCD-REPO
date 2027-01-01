/**
 * Utility functions for handling IST (Indian Standard Time, UTC+5:30) dates and midnight scheduling.
 */

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Converts a Date or ISO timestamp string to YYYY-MM-DD in Asia/Kolkata (IST).
 */
export function toISTDateString(input: string | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return typeof input === 'string' && /^\d{4}-\d{2}-\d{2}/.test(input) ? input.slice(0, 10) : '';
  }
  return istDateFormatter.format(date);
}

/**
 * Shifts a YYYY-MM-DD calendar date string by `deltaDays` using pure UTC date math
 * (immune to host timezone offsets).
 */
export function stepDateString(dateStr: string, deltaDays: number): string {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const target = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns today's date formatted as YYYY-MM-DD in Asia/Kolkata (IST).
 */
export function getTodayIST(): string {
  return istDateFormatter.format(new Date());
}

/**
 * Returns date formatted as YYYY-MM-DD in Asia/Kolkata (IST) offset by `days` from today.
 */
export function getDateOffsetIST(days: number): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  const parts = formatter.formatToParts(new Date());
  const y = parseInt(parts.find((p) => p.type === 'year')!.value);
  const m = parseInt(parts.find((p) => p.type === 'month')!.value) - 1;
  const d = parseInt(parts.find((p) => p.type === 'day')!.value);

  const target = new Date(Date.UTC(y, m, d + days));
  const tY = target.getUTCFullYear();
  const tM = String(target.getUTCMonth() + 1).padStart(2, '0');
  const tD = String(target.getUTCDate()).padStart(2, '0');
  return `${tY}-${tM}-${tD}`;
}

/**
 * Formats a YYYY-MM-DD date into a friendly label for mentors (e.g. "Today", "Tomorrow (Sat, Oct 31)", "Mon, Nov 2", etc.).
 */
export function formatScheduledDateLabel(dateStr: string, todayStr?: string): string {
  const today = todayStr || getTodayIST();
  if (dateStr === today) return 'Today';

  const tomorrow = stepDateString(today, 1);
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;

  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
  const month = d.toLocaleDateString('en-US', { month: 'short' });
  const day = d.getDate();

  if (dateStr === tomorrow) {
    return `Tomorrow (${weekday}, ${month} ${day})`;
  }
  return `${weekday}, ${month} ${day}`;
}

/**
 * Calculates milliseconds remaining until the next 4:00:00 AM IST daily sync.
 */
export function getMsUntilNextScheduledSyncIST(targetHour: number = 4, targetMinute: number = 0): number {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    // Not hour12: false, which calls the hour after midnight 24
    hourCycle: 'h23',
  });

  const parts = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, p.value]));
  const y = parseInt(parts.year, 10);
  const m = parseInt(parts.month, 10) - 1;
  const d = parseInt(parts.day, 10);
  const currentHour = parseInt(parts.hour, 10);
  const currentMinute = parseInt(parts.minute, 10);

  // If already past targetHour:targetMinute today in IST, schedule for tomorrow (d + 1)
  const isPastToday = currentHour > targetHour || (currentHour === targetHour && currentMinute >= targetMinute);
  const targetDay = isPastToday ? d + 1 : d;

  // IST offset is UTC+5:30 = 19,800,000 ms
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nextTargetIstUtcMs = Date.UTC(y, m, targetDay, targetHour, targetMinute, 0) - IST_OFFSET_MS;
  const msUntil = nextTargetIstUtcMs - now.getTime();
  return msUntil > 0 ? msUntil : 1000;
}

/**
 * Backward compatibility alias for 4:00 AM IST sync.
 */
export function getMsUntilNextMidnightIST(): number {
  return getMsUntilNextScheduledSyncIST(4, 0);
}

