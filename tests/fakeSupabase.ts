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
  /** Columns whose migration has not been run, by table. */
  missingColumns?: Record<string, string[]>;
  /** Database functions. One that is not here does not exist. They get the arguments and the tables. */
  rpc?: Record<string, (args: any, tables: Record<string, Row[]>) => any>;
}

const now = () => new Date().toISOString();
/** What the database fills in by itself, where the code reads it back. */
const DEFAULTS: Record<string, () => Row> = {
  round_participants: () => ({ joined_at: now() }),
  round_notices: () => ({ created_at: now() }),
  tasks: () => ({ created_at: now() }),
};

/** Text that looks like a filter's value, as PostgREST reads it. */
const readValue = (text: string) => (text === 'true' ? true : text === 'false' ? false : text);
const likeToRegExp = (pattern: string, flags = '') =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*').replace(/_/g, '.')}$`, flags);

const TESTS: Record<string, (value: any, wanted: any) => boolean> = {
  eq: (v, w) => v === w,
  neq: (v, w) => v !== w,
  gt: (v, w) => v > w,
  gte: (v, w) => v >= w,
  lt: (v, w) => v < w,
  lte: (v, w) => v <= w,
  is: (v, w) => (v ?? null) === (w === 'null' ? null : w),
  like: (v, w) => v != null && likeToRegExp(w).test(v),
  ilike: (v, w) => v != null && likeToRegExp(w, 'i').test(v),
};

/** Nulls come last, and first when it is turned around, as in Postgres. */
const compare = (a: any, b: any) => (a == null || b == null ? Number(a == null) - Number(b == null) : a < b ? -1 : a > b ? 1 : 0);

export function createFakeSupabase(tables: Record<string, Row[]>, { unique = {}, missing = [], missingColumns = {}, rpc = {} }: Options = {}) {
  let nextId = 1000;
  const failing = new Set<string>();
  /** What was asked for, such as "tasks.select", to count queries. */
  const calls: string[] = [];

  const keyOf = (row: Row, columns: string[]) => columns.map((c) => String(row[c]).toLowerCase()).join('|');
  const violated = (table: string, row: Row, self?: Row) =>
    (unique[table] || []).find(
      ({ columns }) =>
        columns.every((c) => row[c] != null) && tables[table].some((r) => r !== self && keyOf(r, columns) === keyOf(row, columns))
    );

  /** The two kinds of joins the code uses: "name:table(count)" and "name:users!table_column_fkey(…)". */
  const embed = (table: string, row: Row, columns: string) => {
    const joined = { ...row };
    for (const [, name, other] of Array.from(columns.matchAll(/(\w+):(\w+)\(count\)/g))) {
      joined[name] = [{ count: (tables[other] || []).filter((r) => r.round_id === row.id).length }];
    }
    for (const [, name, fk, wanted] of Array.from(columns.matchAll(/(\w+):users!(\w+)_fkey\(([^()]*)\)/g))) {
      const person = (tables.users || []).find((u) => u.id === row[fk.slice(table.length + 1)]);
      // Only what was asked for, like the real thing: a forgotten column has to be noticed
      const names = wanted.split(',').map((c) => c.trim());
      joined[name] = person ? (names.includes('*') ? person : Object.fromEntries(names.map((c) => [c, person[c] ?? null]))) : null;
    }
    return joined;
  };

  function from(table: string) {
    const rows = (tables[table] ||= []);
    const filters: Array<(r: Row) => boolean> = [];
    let action: 'select' | 'update' | 'insert' | 'upsert' | 'delete' = 'select';
    let payload: any = null;
    let single = false;
    let max = Infinity;
    let window: [number, number] | null = null;
    let columns = '';
    let counted = false;
    let head = false;
    let conflict: { key: string[]; ignore: boolean } = { key: [], ignore: false };
    const orders: Array<{ column: string; ascending: boolean }> = [];
    const filtered: string[] = [];

    /** The error for a column that does not exist yet: reading it and writing it have their own codes. */
    const missingColumn = () => {
      const written = [payload].flat().flatMap((row) => Object.keys(row || {}));
      for (const column of missingColumns[table] || []) {
        if (written.includes(column)) return { code: 'PGRST204', message: `Could not find the '${column}' column of '${table}' in the schema cache` };
        if (new RegExp(`\\b${column}\\b`).test(columns) || filtered.includes(column)) return { code: '42703', message: `column ${table}.${column} does not exist` };
      }
      return null;
    };

    const run = () => {
      calls.push(`${table}.${action}`);
      if (missing.includes(table)) return { data: null, error: { code: 'PGRST205', message: `no table ${table}` } };
      if (failing.delete(`${table}.${action}`)) return { data: null, error: { message: 'simulated failure' } };
      const noColumn = missingColumn();
      if (noColumn) return { data: null, error: noColumn };
      if (action === 'upsert') {
        const written: Row[] = [];
        for (const row of Array.isArray(payload) ? payload : [payload]) {
          const old = tables[table].find((r) => keyOf(r, conflict.key) === keyOf(row, conflict.key));
          // Like the real thing: a row that was left alone is not in the answer
          if (old && conflict.ignore) continue;
          if (old) Object.assign(old, row);
          else tables[table].push({ id: nextId++, created_at: now(), ...DEFAULTS[table]?.(), ...row });
          written.push(old || tables[table][tables[table].length - 1]);
        }
        if (!columns) return { data: null, error: null };
        return { data: single ? written[0] || null : written, error: null };
      }
      if (action === 'insert') {
        const added = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: nextId++, ...DEFAULTS[table]?.(), ...r }));
        const clash = added.map((r) => violated(table, r)).find(Boolean);
        if (clash) return { data: null, error: { code: '23505', message: `duplicate key violates "${clash.name}"` } };
        rows.push(...added);
        return { data: single ? added[0] : added, error: null };
      }
      let hits = rows.filter((r) => filters.every((f) => f(r)));
      if (action === 'update') {
        const clash = hits.map((r) => violated(table, { ...r, ...payload }, r)).find(Boolean);
        if (clash) return { data: null, error: { code: '23505', message: `duplicate key violates "${clash.name}"` } };
        hits.forEach((r) => Object.assign(r, payload));
      }
      if (action === 'delete') tables[table] = rows.filter((r) => !hits.includes(r));
      if (orders.length > 0) {
        hits = [...hits].sort((a, b) => {
          for (const { column, ascending } of orders) {
            const order = compare(a[column], b[column]);
            if (order !== 0) return ascending ? order : -order;
          }
          return 0;
        });
      }
      const count = counted ? { count: hits.length } : {};
      if (head) return { data: null, error: null, ...count };
      if (window) hits = hits.slice(window[0], window[1] + 1);
      // Like the real thing: never more than 1,000 rows, without saying so.
      hits = hits.slice(0, Math.min(max, 1000)).map((r) => embed(table, r, columns));
      return { data: single ? hits[0] || null : hits, error: null, ...count };
    };

    const q: any = {
      select: (c = '*', { count, head: headOnly = false }: { count?: string; head?: boolean } = {}) => (
        (columns = c), (counted = Boolean(count)), (head = headOnly), q
      ),
      update: (p: Row) => ((action = 'update'), (payload = p), q),
      insert: (p: Row | Row[]) => ((action = 'insert'), (payload = p), q),
      // user_stats has one row per user, the other tables say what makes a row the same.
      upsert: (p: Row | Row[], { onConflict = 'user_id', ignoreDuplicates = false } = {}) => {
        action = 'upsert';
        payload = p;
        conflict = { key: onConflict.split(','), ignore: ignoreDuplicates };
        return q;
      },
      delete: () => ((action = 'delete'), q),
      eq: (k: string, v: any) => (filters.push((r) => r[k] === v), q),
      neq: (k: string, v: any) => (filters.push((r) => r[k] !== v), q),
      gte: (k: string, v: any) => (filters.push((r) => r[k] >= v), q),
      gt: (k: string, v: any) => (filters.push((r) => r[k] > v), q),
      lt: (k: string, v: any) => (filters.push((r) => r[k] < v), q),
      lte: (k: string, v: any) => (filters.push((r) => r[k] <= v), q),
      in: (k: string, v: any[]) => (filters.push((r) => v.includes(r[k])), q),
      is: (k: string, v: any) => (filters.push((r) => (r[k] ?? null) === v), q),
      not: (k: string, op = 'is', v: any = null) => (filters.push((r) => !TESTS[op](r[k], v)), q),
      like: (k: string, v: string) => (filters.push((r) => TESTS.like(r[k], v)), q),
      ilike: (k: string, v: string) => (filters.push((r) => TESTS.ilike(r[k], v)), q),
      /** For columns that hold a list. */
      contains: (k: string, v: any[]) => (filters.push((r) => v.every((one) => (r[k] || []).includes(one))), q),
      overlaps: (k: string, v: any[]) => (filters.push((r) => v.some((one) => (r[k] || []).includes(one))), q),
      match: (m: Row) => (filters.push((r) => Object.entries(m).every(([k, v]) => r[k] === v)), q),
      // "column.is.null,column.lt.2026-12-30", without brackets or commas in the values
      or: (expr: string) => {
        const parts = expr.split(',').map((part) => part.match(/^(\w+)\.(not\.)?(\w+)\.(.*)$/)!);
        return filters.push((r) => parts.some(([, key, not, op, value]) => TESTS[op](r[key], readValue(value)) !== Boolean(not))), q;
      },
      order: (column: string, { ascending = true } = {}) => (orders.push({ column, ascending }), q),
      range: (a: number, b: number) => ((window = [a, b]), q),
      limit: (n: number) => ((max = n), q),
      maybeSingle: () => ((single = true), q),
      single: () => ((single = true), q),
      then: (ok: any, bad: any) => Promise.resolve().then(run).then(ok, bad),
    };
    if (missingColumns[table]) {
      for (const name of ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'is', 'not']) {
        const filter = q[name];
        q[name] = (column: string, ...rest: any[]) => (filtered.push(column), filter(column, ...rest));
      }
    }
    return q;
  }

  const callRpc = async (name: string, args: any = {}) => {
    calls.push(`rpc.${name}`);
    if (!rpc[name]) return { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${name} in the schema cache` } };
    if (failing.delete(`rpc.${name}`)) return { data: null, error: { message: 'simulated failure' } };
    return { data: rpc[name](args, tables), error: null };
  };

  return { from, rpc: callRpc, tables, calls, failNext: (what: string) => failing.add(what) };
}

/** Tasks solved at these times, next to one that is never solved: there was always something to do. */
export const solvedAt = (times: string[]) => [
  { status: 'Pending' as const, assigned_date: '2026-01-01', created_at: '2026-01-01T06:00:00Z', completed_at: null },
  ...times.map((t) => ({ status: 'Completed' as const, assigned_date: t.slice(0, 10), created_at: t, completed_at: t })),
];
