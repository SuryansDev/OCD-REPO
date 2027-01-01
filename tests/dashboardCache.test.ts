import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkSignedIn, signedInUserId } from '@/lib/signedInUser';

/** What the browser keeps: the session cookie that Supabase writes, and the storage of the tab. */
const COOKIE = 'sb-placeholder-auth-token';
const session = (id: string) => `base64-${Buffer.from(JSON.stringify({ access_token: 'a.b.c', user: { id, name: 'Ünal ✓' } })).toString('base64url')}`;
const page = { cookie: '' };
const signIn = (id: string) => { page.cookie = `theme=dark; ${COOKIE}=${session(id)}`; };
const signOut = () => { page.cookie = 'theme=dark'; };

let stored: Map<string, string>;
let full: boolean;

/** As after a reload of the page: the memory is empty, the storage of the tab is not. */
async function openPage() {
  vi.resetModules();
  return { ...(await import('@/lib/dashboardCache')), ...(await import('@/lib/pageCache')) };
}
const data = (id: string, over = {}) => ({ profile: { id, full_name: id } as any, myTasks: [{ id: 1, assigned_to: id }] as any[], ...over });

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
  stored = new Map();
  full = false;
  vi.stubGlobal('window', {});
  vi.stubGlobal('document', page);
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => { if (full) throw new Error('QuotaExceededError'); stored.set(key, value); },
    removeItem: (key: string) => stored.delete(key),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('who is signed in', () => {
  it('comes from the session cookie, also when it is split', () => {
    signIn('asha');
    expect(signedInUserId()).toBe('asha');
    const value = session('ravi');
    page.cookie = `${COOKIE}.1=${value.slice(40)}; ${COOKIE}.0=${value.slice(0, 40)}`;
    expect(signedInUserId()).toBe('ravi');
    page.cookie = `${COOKIE}=${encodeURIComponent(JSON.stringify({ user: { id: 'old format' } }))}`;
    expect(signedInUserId()).toBe('old format');
  });

  it.each([['nothing', ''], ['a broken one', `${COOKIE}=base64-%%%`], ['one of another project', `sb-other-auth-token=${session('asha')}`]])('is nobody with %s', (_, cookie) => {
    page.cookie = cookie;
    expect(signedInUserId()).toBeNull();
  });

  it('is still somebody when only the server cannot be reached', async () => {
    signIn('asha');
    const answer = (user: any, error: any) => checkSignedIn({ getUser: async () => ({ data: { user }, error }) } as any);
    expect(await answer({ id: 'asha' }, null)).toBe('asha');
    expect(await answer(null, { __isAuthError: true, name: 'AuthRetryableFetchError', status: 0 })).toBe('asha');
    expect(await answer(null, { __isAuthError: true, name: 'AuthApiError', status: 500 })).toBe('asha');
    expect(await answer(null, { __isAuthError: true, name: 'AuthSessionMissingError', status: 400 })).toBeNull();
    expect(await answer(null, { __isAuthError: true, name: 'AuthApiError', status: 403 })).toBeNull();
  });
});

describe('the copy of the dashboard', () => {
  it('comes back for the same person, also after a reload', async () => {
    signIn('asha');
    const first = await openPage();
    first.setDashboardCache(data('asha'));
    first.setDashboardCache({ leaderboardData: [7] }, 'asha');
    const again = await openPage();
    expect(again.getDashboardCache()).toMatchObject({ ...data('asha'), leaderboardData: [7] });
  });

  it('is never shown to the next person in the same tab, with or without a reload', async () => {
    signIn('asha');
    const tab = await openPage();
    tab.setDashboardCache(data('asha'));
    signIn('ravi');
    expect(tab.getDashboardCache()).toBeNull();
    expect(stored.size).toBe(0);

    signIn('asha');
    tab.setDashboardCache(data('asha'));
    signIn('ravi');
    expect((await openPage()).getDashboardCache()).toBeNull();
    expect(stored.size).toBe(0);
  });

  it('is not written by an answer that arrives after the logout', async () => {
    signIn('asha');
    const tab = await openPage();
    signOut();
    tab.clearDashboardCache();
    tab.setDashboardCache(data('asha'));
    tab.updateCachedProfile({ full_name: 'late' });
    expect(stored.size).toBe(0);

    signIn('ravi');
    tab.setDashboardCache(data('asha'));
    expect(tab.getDashboardCache()).toBeNull();
  });

  it('does not mix lists of two people', async () => {
    signIn('asha');
    const tab = await openPage();
    tab.setDashboardCache(data('asha', { menteeAllTasks: [1] }));
    signIn('ravi');
    tab.setDashboardCache({ leaderboardData: [7] }, 'asha');
    tab.setDashboardCache(data('ravi'));
    expect(tab.getDashboardCache()).toMatchObject({ ...data('ravi'), menteeAllTasks: [], leaderboardData: [] });
  });

  it('is thrown away when it is from before it had an owner', async () => {
    stored.set('ocd_dashboard_cache', JSON.stringify({ profile: null, myTasks: [1], timestamp: Date.now() }));
    signIn('ravi');
    expect((await openPage()).getDashboardCache()).toBeNull();
  });

  it('leaves no old copy behind when the storage is full, and ends after ten minutes', async () => {
    signIn('asha');
    const tab = await openPage();
    tab.setDashboardCache(data('asha'));
    full = true;
    tab.setDashboardCache(data('asha', { myTasks: [] }));
    expect((await openPage()).getDashboardCache()).toBeNull();

    vi.useFakeTimers();
    tab.setDashboardCache(data('asha'));
    vi.advanceTimersByTime(10 * 60_000);
    expect(tab.getDashboardCache()).toBeNull();
  });
});

describe('the copies of the other pages', () => {
  it('belong to one person too', async () => {
    signIn('asha');
    const tab = await openPage();
    tab.setPageCache('viewer', 'Asha');
    expect(tab.getPageCache('viewer')).toBe('Asha');
    signIn('ravi');
    expect(tab.getPageCache('viewer')).toBeNull();
    // Loaded for the last person, but here only now
    tab.setPageCache('profile:viewer', 'Asha', 'asha');
    expect(tab.getPageCache('profile:viewer')).toBeNull();
    signIn('asha');
    expect(tab.getPageCache('viewer')).toBeNull();
  });

  it('are not kept after the logout', async () => {
    signIn('asha');
    const tab = await openPage();
    tab.setPageCache('rounds', [1]);
    signOut();
    tab.setPageCache('contests', [2]);
    expect([tab.getPageCache('rounds'), tab.getPageCache('contests')]).toEqual([null, null]);
  });
});
