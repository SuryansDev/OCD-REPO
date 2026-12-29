/**
 * A tiny in-memory stand-in for the Supabase client: just the filters and
 * operations the tested code uses, applied to plain arrays.
 */
type Row = Record<string, any>;

export function createFakeSupabase(tables: Record<string, Row[]>) {
  let nextId = 1000;
  const failing = new Set<string>();

  function from(table: string) {
    const rows = (tables[table] ||= []);
    const filters: Array<(r: Row) => boolean> = [];
    let action: 'select' | 'update' | 'insert' | 'delete' = 'select';
    let payload: any = null;
    let single = false;
    let max = Infinity;
    let window: [number, number] | null = null;

    const run = () => {
      if (failing.delete(`${table}.${action}`)) return { data: null, error: { message: 'simulated failure' } };
      if (action === 'insert') {
        const added = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: nextId++, ...r }));
        rows.push(...added);
        return { data: added, error: null };
      }
      let hits = rows.filter((r) => filters.every((f) => f(r)));
      if (action === 'update') hits.forEach((r) => Object.assign(r, payload));
      if (action === 'delete') tables[table] = rows.filter((r) => !hits.includes(r));
      if (window) hits = hits.slice(window[0], window[1] + 1);
      // Like the real thing: never more than 1,000 rows, without saying so.
      hits = hits.slice(0, Math.min(max, 1000)).map((r) => ({ ...r }));
      return { data: single ? hits[0] || null : hits, error: null };
    };

    const q: any = {
      select: () => q,
      update: (p: Row) => ((action = 'update'), (payload = p), q),
      insert: (p: Row | Row[]) => ((action = 'insert'), (payload = p), q),
      // Good enough for user_stats, the only table that is upserted: one row per user.
      upsert: (p: Row | Row[]) => {
        const incoming = Array.isArray(p) ? p : [p];
        tables[table] = rows.filter((r) => !incoming.some((n) => n.user_id === r.user_id));
        tables[table].push(...incoming);
        return Promise.resolve({ data: null, error: null });
      },
      delete: () => ((action = 'delete'), q),
      eq: (k: string, v: any) => (filters.push((r) => r[k] === v), q),
      neq: (k: string, v: any) => (filters.push((r) => r[k] !== v), q),
      gte: (k: string, v: any) => (filters.push((r) => r[k] >= v), q),
      lte: (k: string, v: any) => (filters.push((r) => r[k] <= v), q),
      in: (k: string, v: any[]) => (filters.push((r) => v.includes(r[k])), q),
      not: (k: string) => (filters.push((r) => r[k] != null), q),
      match: (m: Row) => (filters.push((r) => Object.entries(m).every(([k, v]) => r[k] === v)), q),
      // Only the one shape the code uses: "column is null or before a date".
      or: (expr: string) => {
        const [, key, date] = expr.match(/^(\w+)\.is\.null,\w+\.lt\.(.+)$/)!;
        return filters.push((r) => r[key] == null || r[key] < date), q;
      },
      order: () => q,
      range: (a: number, b: number) => ((window = [a, b]), q),
      limit: (n: number) => ((max = n), q),
      maybeSingle: () => ((single = true), q),
      single: () => ((single = true), q),
      then: (ok: any, bad: any) => Promise.resolve().then(run).then(ok, bad),
    };
    return q;
  }

  return { from, tables, failNext: (what: string) => failing.add(what) };
}

/** Tasks solved at these times, next to one that is never solved: there was always something to do. */
export const solvedAt = (times: string[]) => [
  { status: 'Pending' as const, assigned_date: '2026-01-01', created_at: '2026-01-01T06:00:00Z', completed_at: null },
  ...times.map((t) => ({ status: 'Completed' as const, assigned_date: t.slice(0, 10), created_at: t, completed_at: t })),
];
