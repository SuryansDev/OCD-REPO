/**
 * A tiny in-memory stand-in for the Supabase client: just the filters and
 * operations the tested code uses, applied to plain arrays.
 */
type Row = Record<string, any>;

interface Options {
  /** Columns that must be unique together. Small and capital letters are the same, empty ones are not compared. */
  unique?: Record<string, Array<{ name: string; columns: string[] }>>;
  /** Tables whose migration has not been run. */
  missing?: string[];
}

export function createFakeSupabase(tables: Record<string, Row[]>, { unique = {}, missing = [] }: Options = {}) {
  let nextId = 1000;
  const failing = new Set<string>();

  const keyOf = (row: Row, columns: string[]) => columns.map((c) => String(row[c]).toLowerCase()).join('|');
  const violated = (table: string, row: Row) =>
    (unique[table] || []).find(
      ({ columns }) =>
        columns.every((c) => row[c] != null) && tables[table].some((r) => keyOf(r, columns) === keyOf(row, columns))
    );

  function from(table: string) {
    const rows = (tables[table] ||= []);
    const filters: Array<(r: Row) => boolean> = [];
    let action: 'select' | 'update' | 'insert' | 'delete' = 'select';
    let payload: any = null;
    let single = false;
    let max = Infinity;
    let window: [number, number] | null = null;

    const run = () => {
      if (missing.includes(table)) return { data: null, error: { code: 'PGRST205', message: `no table ${table}` } };
      if (failing.delete(`${table}.${action}`)) return { data: null, error: { message: 'simulated failure' } };
      if (action === 'insert') {
        const added = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: nextId++, ...r }));
        const clash = added.map((r) => violated(table, r)).find(Boolean);
        if (clash) return { data: null, error: { code: '23505', message: `duplicate key violates "${clash.name}"` } };
        rows.push(...added);
        return { data: single ? added[0] : added, error: null };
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
      // user_stats has one row per user, the other tables say what makes a row the same.
      upsert: (p: Row | Row[], { onConflict = 'user_id' } = {}) => {
        if (missing.includes(table)) return Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'missing' } });
        const key = onConflict.split(',');
        for (const row of Array.isArray(p) ? p : [p]) {
          const old = tables[table].find((r) => keyOf(r, key) === keyOf(row, key));
          if (old) Object.assign(old, row);
          else tables[table].push({ id: nextId++, created_at: new Date().toISOString(), ...row });
        }
        return Promise.resolve({ data: null, error: null });
      },
      delete: () => ((action = 'delete'), q),
      eq: (k: string, v: any) => (filters.push((r) => r[k] === v), q),
      neq: (k: string, v: any) => (filters.push((r) => r[k] !== v), q),
      gte: (k: string, v: any) => (filters.push((r) => r[k] >= v), q),
      lt: (k: string, v: any) => (filters.push((r) => r[k] < v), q),
      lte: (k: string, v: any) => (filters.push((r) => r[k] <= v), q),
      in: (k: string, v: any[]) => (filters.push((r) => v.includes(r[k])), q),
      is: (k: string, v: any) => (filters.push((r) => (r[k] ?? null) === v), q),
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
