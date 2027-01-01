import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBusyIds, createLoadOrder, createSwitchSaver } from '@/components/dashboard/inOrder';

/** Just enough of React to run the hook without a page: it keeps the state, and `show` renders again. */
const hooks = vi.hoisted(() => ({ slots: [] as any[], at: 0, first: true }));
vi.mock('react', () => {
  const slot = (make: () => any) => {
    const i = hooks.at++;
    if (hooks.first) hooks.slots[i] = make();
    return hooks.slots[i];
  };
  return {
    useState: (initial: any) => {
      const state = slot(() => {
        const made: any = [typeof initial === 'function' ? initial() : initial, null];
        made[1] = (next: any) => { made[0] = typeof next === 'function' ? next(made[0]) : next; };
        return made;
      });
      return [...state];
    },
    useRef: (initial: any) => slot(() => ({ current: initial })),
    useCallback: (run: any) => slot(() => run),
    useEffect: (run: () => void) => { if (hooks.first) run(); },
  };
});
const { toast, db } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  db: { calls: [] as string[], answer: async (_call: string): Promise<any> => ({ error: null }) },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock('@/components/motion/useIsomorphicLayoutEffect', () => ({ useIsomorphicLayoutEffect: () => {} }));
vi.mock('@/components/Confetti', () => ({ CONFETTI_MS: 1 }));
vi.mock('@/components/Toast', () => ({ toast }));
vi.mock('@/lib/bridge/messages', () => ({ listenToExtension: () => () => {}, sendToExtension: () => {} }));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (table: string) => {
      const call = [table];
      const query: any = new Proxy({}, {
        get: (_, key: string) =>
          key === 'then'
            ? (done: any, fail: any) => { const text = call.join(' '); db.calls.push(text); return db.answer(text).then(done, fail); }
            : (...args: any[]) => { call.push(`${key}(${args.map((a) => JSON.stringify(a)).join(',')})`); return query; },
      });
      return query;
    },
  }),
}));
import { useDashboard } from '@/components/dashboard/useDashboard';

const core = (over: any = {}) => ({
  profile: { id: 'me', accepting_mentees: true }, myTasks: [], mentees: [], mentors: [], assignedTasks: [], users: [], pendingRequests: [],
  incomingRequests: [{ id: 1, mentee_id: 'a' }, { id: 2, mentee_id: 'b' }], ...over,
});
let server: (url: string, init?: any) => Promise<any>;
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const show = () => { hooks.at = 0; return useDashboard(); };
async function open(answer: typeof server) {
  server = answer;
  Object.assign(hooks, { slots: [], at: 0, first: true });
  useDashboard();
  hooks.first = false;
  await settle();
}
const always = (over: any = {}) => async (url: string) => (url === '/api/dashboard' ? core(over) : null);
const later = () => { let done!: (value: any) => void; const answer = new Promise<any>((resolve) => { done = resolve; }); return { answer, done }; };

beforeEach(() => {
  vi.clearAllMocks();
  db.calls = [];
  db.answer = async () => ({ error: null });
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('confirm', () => true);
  vi.stubGlobal('fetch', async (url: string, init?: any) => {
    const body = await server(url, init);
    return body ? Response.json(body) : new Response('', { status: 500 });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('accepting a student', () => {
  it('does not report success when the request could not be closed, and keeps it in the list', async () => {
    await open(always());
    db.answer = async (call) => ({ error: call.startsWith('mentorship_requests') ? { message: 'refused' } : null });
    await show().acceptRequest(1, 'a', 'Asha');
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith('Request Still Open', expect.stringContaining('Asha'));
    expect(show().incomingRequests.map((r: any) => r.id)).toEqual([1, 2]);
  });

  it('keeps every request busy on its own, and ignores a second click', async () => {
    await open(always());
    const waits = { a: later(), b: later() };
    db.answer = (call) => (call.includes('"mentee_id":"a"') ? waits.a.answer : call.includes('"mentee_id":"b"') ? waits.b.answer : Promise.resolve({ error: null }));
    const first = show().acceptRequest(1, 'a', 'Asha');
    show().acceptRequest(1, 'a', 'Asha');
    const second = show().acceptRequest(2, 'b', 'Ravi');
    await settle();
    expect(db.calls).toHaveLength(2);
    expect(Array.from(show().busyRequestIds)).toEqual([1, 2]);
    waits.b.done({ error: null });
    await second;
    expect(Array.from(show().busyRequestIds)).toEqual([1]);
    waits.a.done({ error: null });
    await first;
    expect(show().busyRequestIds.size).toBe(0);
  });
});

describe('a load that was overtaken', () => {
  it('never replaces a newer one, and its failure is not shown either', async () => {
    await open(always());
    const slow = later();
    let loads = 0;
    server = async (url) => (url !== '/api/dashboard' ? null : ++loads === 1 ? slow.answer : core({ myTasks: [{ id: 2 }] }));
    const old = show().refresh();
    await show().refresh();
    slow.done(core({ myTasks: [{ id: 1 }] }));
    await old;
    expect(show().myTasks).toEqual([{ id: 2 }]);

    const failing = later();
    loads = 0;
    server = async (url) => (url !== '/api/dashboard' ? null : ++loads === 1 ? failing.answer : core());
    const failed = show().refresh();
    await show().refresh();
    failing.done(null);
    await failed;
    expect(show().loadFailed).toBe(false);
  });

  it('is loaded again when something was changed here in the meantime', async () => {
    await open(always());
    const slow = later();
    let loads = 0;
    server = async (url) => (url !== '/api/dashboard' ? null : ++loads === 1 ? slow.answer : core({ incomingRequests: [{ id: 2 }] }));
    const old = show().refresh();
    await show().declineRequest(1, 'Asha');
    slow.done(core());
    await old;
    expect(loads).toBe(2);
    expect(show().incomingRequests).toEqual([{ id: 2 }]);
  });
});

it('keeps no list of the last person when somebody else is signed in by now', async () => {
  await open(async (url) => (url === '/api/dashboard' ? core({ mentees: [{ id: 'a' }] }) : url === '/api/tasks/mentees' ? { tasks: [{ id: 9 }] } : null));
  expect(show().menteeAllTasks).toEqual([{ id: 9 }]);
  server = async (url) => (url === '/api/dashboard' ? core({ profile: { id: 'you' }, mentees: [{ id: 'b' }] }) : null);
  await show().refresh();
  expect(show()).toMatchObject({ profile: { id: 'you' }, menteeAllTasks: [] });
});

it('shows the promotion once per visit, also when the database could not note it', async () => {
  await open(always({ profile: { id: 'me', just_promoted: true } }));
  expect(show().profile?.just_promoted).toBe(true);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  db.answer = async () => ({ error: { message: 'no such column' } });
  await show().acknowledgePromotion();
  await show().refresh();
  expect(show().profile?.just_promoted).toBe(false);
});

it('lets a student ask a former mentor again', async () => {
  await open(always());
  db.answer = async (call) => (call.includes('maybeSingle') ? { data: { id: 5, status: 'approved' }, error: null } : { error: null });
  expect(await show().requestMentor('m')).toBe(true);
  expect(db.calls.slice(1)).toEqual([
    'mentorship_requests delete() eq("id",5)',
    'mentorship_requests insert({"mentor_id":"m","mentee_id":"me","status":"pending"})',
  ]);
  // Accepted a moment ago, which this page does not know yet
  db.calls = [];
  server = always({ mentors: [{ id: 'm' }] });
  expect(await show().requestMentor('m')).toBe(false);
  expect(db.calls).toHaveLength(1);
});

describe('the helpers', () => {
  it('order loads', () => {
    const order = createLoadOrder();
    const [first, second] = [order.start(), order.start()];
    expect([second.arrive(), first.isOld(), first.arrive()]).toEqual(['show', true, 'drop']);
    const third = order.start();
    order.changed();
    expect([third.arrive(), order.start().arrive()]).toEqual(['again', 'show']);
  });

  it('free a row also after an error', async () => {
    const seen: number[] = [];
    const run = createBusyIds<number>((busy) => seen.push(busy.size));
    await expect(run(1, async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(seen).toEqual([1, 0]);
  });

  it('save a switch in order, and go back to what is really stored', async () => {
    const saved: boolean[] = [];
    const back: boolean[] = [];
    const save = createSwitchSaver<boolean>(async (value) => { await settle(); saved.push(value); return saved.length === 2 ? 'refused' : null; }, (stored) => back.push(stored));
    const first = save(false, true);
    save(true, false);
    await first;
    // Off was stored, on was refused
    expect([saved, back]).toEqual([[false, true], [false]]);
    await save(true, false);
    expect(back).toEqual([false]);
  });
});
