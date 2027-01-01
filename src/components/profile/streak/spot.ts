/** In place of a weekday: the bar with the total of the week. */
export const WEEK_TOTAL = 7;

/** A day (0 to 6) or the total of a week (WEEK_TOTAL). */
export interface Spot {
  week: number;
  day: number;
}

/** Where a key leads from a day, counted from the first day of the calendar. Undefined for other keys. */
export function dayAfterKey(key: string, spot: Spot | null, first: number, last: number): number | undefined {
  // The total of a week sits under its last day
  const onTotal = spot?.day === WEEK_TOTAL;
  const at = spot ? Math.min(spot.week * 7 + Math.min(spot.day, 6), last) : last;
  const moves: Record<string, number> = {
    ArrowLeft: at - 7,
    ArrowRight: at + 7,
    ArrowUp: onTotal ? at : at - 1,
    ArrowDown: at + 1,
    Home: first,
    End: last,
  };
  return moves[key];
}
