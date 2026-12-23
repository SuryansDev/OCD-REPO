import { useMemo, useState } from 'react';
import type { DashboardCacheData } from '@/lib/dashboardCache';
import { compareWeekly } from '@/lib/weekly';

export type LeaderboardTab =
  | 'streak' | 'week' | 'lc_rating' | 'cf_rating' | 'total_solved' | 'lc_contest' | 'cf_contest';
export type YearFilter = 'all' | '1' | '2' | '3' | '4' | 'Alumni';
export type ContestOption = { name: string; date: string; count: number };

export const LEADERBOARD_PER_PAGE = 5;
const NO_RANK = 999_999;
const TWO_HOURS_MS = 2 * 3600 * 1000;

const totalSolved = (e: any) => (e.lc_total_solved || 0) + (e.cf_total_solved || 0);

/** Contests that at least one student's latest result belongs to, newest first. */
function listContests(entries: any[], platform: 'lc' | 'cf'): ContestOption[] {
  const contests = new Map<string, ContestOption>();
  for (const entry of entries) {
    const name = entry[`${platform}_latest_contest_name`];
    const date = entry[`${platform}_latest_contest_date`];
    if (!name || !date) continue;
    const existing = contests.get(name);
    if (existing) existing.count++;
    else contests.set(name, { name, date, count: 1 });
  }
  return Array.from(contests.values()).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

/**
 * The chosen contest and the names that count as the same one: Codeforces runs
 * Div. 1 and Div. 2 as separate contests at the same time.
 */
function useContestFilter(entries: any[], platform: 'lc' | 'cf', latest: { name?: string; relatedNames?: string[] }) {
  const [selected, setSelected] = useState('latest');
  const available = useMemo(() => listContests(entries, platform), [entries, platform]);

  const latestNames = latest.relatedNames?.length ? latest.relatedNames : latest.name ? [latest.name] : [];
  const hasLatest = available.some((c) => latestNames.includes(c.name));
  const mostRecent = (hasLatest ? latest.name : available[0]?.name) || latest.name || 'Latest Contest';
  const active = selected === 'latest' ? mostRecent : selected;

  let names = [active];
  if (platform === 'cf') {
    const entry = available.find((c) => c.name === active);
    if (latestNames.includes(active)) names = latestNames;
    else if (entry) {
      names = available
        .filter((c) => Math.abs(Date.parse(c.date) - Date.parse(entry.date)) <= TWO_HOURS_MS)
        .map((c) => c.name);
    }
  }

  const tookPart = (e: any) => {
    const name = e[`${platform}_latest_contest_name`];
    return Boolean(name) && (active === 'all' || names.includes(name));
  };
  return { selected, setSelected, available, mostRecent, active, tookPart };
}

export type ContestFilter = ReturnType<typeof useContestFilter>;

export function useLeaderboard(entries: any[], latestContests: DashboardCacheData['latestContests'], viewerId?: string) {
  const [tab, setTab] = useState<LeaderboardTab>('streak');
  const [year, setYear] = useState<YearFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const lc = useContestFilter(entries, 'lc', { name: latestContests.lc?.title });
  const cf = useContestFilter(entries, 'cf', latestContests.cf || {});

  const inYear = year === 'all' ? entries : entries.filter((e) => e.user?.year === year);
  const by = (value: (e: any) => number) => (a: any, b: any) => value(b) - value(a);

  const sorted = (() => {
    switch (tab) {
      case 'streak':
        return [...inYear].sort(by((e) => e.current_streak || 0));
      case 'week':
        return inYear.filter((e) => e.week?.solved > 0).sort((a, b) => compareWeekly(a.week, b.week));
      case 'lc_rating':
        return [...inYear].sort(by((e) => e.lc_rating || 0));
      case 'cf_rating':
        return [...inYear].sort(by((e) => e.cf_rating || 0));
      case 'total_solved':
        return [...inYear].sort(by(totalSolved));
      case 'lc_contest':
        return inYear.filter(lc.tookPart).sort(by((e) => -(e.lc_latest_contest_rank || NO_RANK)));
      case 'cf_contest':
        return inYear.filter(cf.tookPart).sort(by((e) => -(e.cf_latest_contest_rank || NO_RANK)));
    }
  })();

  const query = search.toLowerCase().trim();
  const filtered = sorted
    .map((entry, i) => ({ entry, rank: i + 1 }))
    .filter(
      ({ entry }) =>
        !query ||
        (entry.user?.full_name || '').toLowerCase().includes(query) ||
        (entry.user?.roll_number || '').toLowerCase().includes(query)
    );

  const pages = Math.max(1, Math.ceil(filtered.length / LEADERBOARD_PER_PAGE));
  const safePage = Math.min(Math.max(1, page), pages);
  const myIndex = sorted.findIndex((e) => e.user_id === viewerId);

  /** Any change of filter starts again from the first page. */
  const fromFirstPage = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(1);
  };

  return {
    tab,
    setTab: fromFirstPage(setTab),
    year,
    setYear: fromFirstPage(setYear),
    search,
    setSearch: fromFirstPage(setSearch),
    page: safePage,
    pages,
    setPage,
    total: sorted.length,
    filteredCount: filtered.length,
    rows: filtered.slice((safePage - 1) * LEADERBOARD_PER_PAGE, safePage * LEADERBOARD_PER_PAGE),
    myEntry: myIndex === -1 ? null : sorted[myIndex],
    myRank: myIndex === -1 ? null : myIndex + 1,
    lc: { ...lc, setSelected: fromFirstPage(lc.setSelected), turnout: inYear.filter(lc.tookPart).length },
    cf: { ...cf, setSelected: fromFirstPage(cf.setSelected), turnout: inYear.filter(cf.tookPart).length },
  };
}
