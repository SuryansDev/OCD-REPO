import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as callback } from '@/app/auth/callback/route';
import { saveProfile } from '@/app/onboarding/saveProfile';
import { isCronRequest } from '@/lib/server/viewer';
import { updateSession } from '@/lib/supabase/middleware';
import { config } from '@/middleware';
import { createFakeSupabase } from './fakeSupabase';

const session = vi.hoisted(() => ({ db: null as any, user: null as any }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: session.user } }),
      exchangeCodeForSession: async () => ({ data: { user: session.user }, error: null }),
      signOut: async () => ({}),
    },
    from: session.db.from,
  }),
}));

const account = (over = {}) => ({ id: 'me', email: 'me@nitkkr.ac.in', role: 'user', approval_status: 'approved', roll_number: '1', year: '2', ...over });
const signIn = (profile: any, email = 'me@nitkkr.ac.in') => {
  session.user = { id: 'me', email };
  session.db = createFakeSupabase({ users: profile ? [profile] : [] });
};

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('the secret of the scheduled jobs', () => {
  const ask = (headers: Record<string, string>, query = '') => isCronRequest(new NextRequest(`http://localhost/api/cron/sync${query}`, { headers }));

  it('is taken from headers only', () => {
    vi.stubEnv('CRON_SECRET', 's3cret');
    expect(ask({ authorization: 'Bearer s3cret' })).toBe(true);
    expect(ask({ 'x-cron-secret': 's3cret' })).toBe(true);
    expect(ask({ 'x-cron-key': 's3cret' })).toBe(true);
    for (const query of ['?cron_secret=s3cret', '?key=s3cret']) expect(ask({}, query)).toBe(false);
  });

  it('has to be right, and has to be set', () => {
    vi.stubEnv('CRON_SECRET', 's3cret');
    for (const value of ['Bearer wrong', 'Bearer s3cret2', 's3cret', 'Bearer ']) expect(ask({ authorization: value })).toBe(false);
    expect(ask({})).toBe(false);
    vi.stubEnv('CRON_SECRET', '');
    expect(ask({ authorization: 'Bearer ' })).toBe(false);
  });
});

describe('the middleware', () => {
  const visit = async (path: string) => {
    const response = await updateSession(new NextRequest(`http://localhost${path}`));
    return response.headers.get('location')?.replace('http://localhost', '') ?? 'stays';
  };

  it('sends nobody to the sign-up form because the database did not answer', async () => {
    signIn(account({ role: 'admin' }));
    for (const path of ['/admin', '/dashboard', '/login']) {
      session.db.failNext('users.select');
      expect(await visit(path)).toBe('stays');
    }
  });

  it('knows where everybody belongs', async () => {
    signIn(account());
    expect(await visit('/')).toBe('/dashboard');
    expect(await visit('/admin')).toBe('/dashboard');
    expect(await visit('/dashboard')).toBe('stays');
    signIn(account({ role: 'admin' }));
    expect(await visit('/onboarding')).toBe('/admin');
    signIn(account({ approval_status: 'pending' }));
    expect(await visit('/dashboard')).toBe('/pending');
    signIn(null);
    expect(await visit('/dashboard')).toBe('/onboarding');
    session.user = null;
    expect(await visit('/dashboard')).toBe('/login');
    expect(await visit('/contests')).toBe('/login?next=%2Fcontests');
  });

  it('is not asked about pictures and the sign-in itself', () => {
    const runs = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);
    expect(['/', '/login', '/dashboard', '/rounds/1/solve/A', '/logos-of-others'].map(runs)).toEqual([true, true, true, true, true]);
    expect(['/icon.svg', '/logos/codeforces.svg', '/auth/callback', '/api/tasks', '/_next/static/x.js'].map(runs)).toEqual([false, false, false, false, false]);
  });
});

describe('coming back from Google', () => {
  const comeBack = async (cookie = '') => callback(new NextRequest('http://localhost/auth/callback?code=x', { headers: { cookie } }));
  const target = (response: Response) => response.headers.get('location')?.replace('http://localhost', '');

  it('does not treat an admin as a new student when the database did not answer', async () => {
    signIn(account({ role: 'admin' }));
    session.db.failNext('users.select');
    expect(target(await comeBack())).toBe('/dashboard');
    expect(target(await comeBack())).toBe('/admin');
  });

  it('forgets the page to go to when the address is refused', async () => {
    signIn(null, 'me@gmail.com');
    const response = await comeBack('ocd-next=%2Frounds%2F1');
    expect(target(response)).toMatch(/^\/login\?error=/);
    expect(response.headers.get('set-cookie')).toMatch(/Path=\/auth\/callback.*Max-Age=0/i);
  });
});

describe('the sign-up form', () => {
  const fields = { roll_number: '9', year: '1', branch: 'CSE', contact_number: '1', cf_handle: 'a', lc_handle: 'b' };
  const user = { id: 'me', email: 'me@nitkkr.ac.in', user_metadata: { name: 'Me' } };

  it('never changes the role or the approval of an account that exists', async () => {
    const db = createFakeSupabase({ users: [account({ role: 'admin', full_name: 'Boss' }), account({ id: 'other' })] });
    expect(await saveProfile(db, user, fields)).toBeNull();
    expect(db.tables.users[0]).toMatchObject({ role: 'admin', approval_status: 'approved', full_name: 'Boss', ...fields });
    expect(db.tables.users[1]).toMatchObject({ roll_number: '1', year: '2' });
  });

  it('makes a new account wait for approval', async () => {
    const db = createFakeSupabase({ users: [] });
    expect(await saveProfile(db, user, fields)).toBeNull();
    expect(db.tables.users).toMatchObject([{ id: 'me', full_name: 'Me', role: 'user', approval_status: 'pending', ...fields }]);
  });

  it('says what went wrong, and makes no second account then', async () => {
    const db = createFakeSupabase({ users: [] });
    db.failNext('users.update');
    expect(await saveProfile(db, user, fields)).toBe('simulated failure');
    expect(db.tables.users).toEqual([]);
  });
});
