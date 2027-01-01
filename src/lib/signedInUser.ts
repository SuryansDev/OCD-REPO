import { stringFromBase64URL } from '@supabase/ssr';
import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';

const BASE64_PREFIX = 'base64-';

/** The same name as supabase-js gives its session. */
function sessionCookieName(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}

function readUserId(cookies: string): string | null {
  const jar = new Map<string, string>();
  for (const part of cookies.split(';')) {
    const at = part.indexOf('=');
    if (at > 0) jar.set(part.slice(0, at).trim(), part.slice(at + 1).trim());
  }

  const name = sessionCookieName();
  // A long session is split into name.0, name.1, …
  let value = jar.get(name) ?? '';
  for (let i = 0; !jar.has(name) && jar.has(`${name}.${i}`); i++) value += jar.get(`${name}.${i}`);
  if (!value) return null;

  value = decodeURIComponent(value);
  const session = JSON.parse(value.startsWith(BASE64_PREFIX) ? stringFromBase64URL(value.slice(BASE64_PREFIX.length)) : value);
  return typeof session?.user?.id === 'string' ? session.user.id : null;
}

let last: { cookies: string; userId: string | null } | null = null;

/**
 * Who is signed in in this browser right now, without asking the server. Null when nobody is.
 * Only for deciding whose data may be kept or shown: it proves nothing to the server.
 */
export function signedInUserId(): string | null {
  if (typeof document === 'undefined') return null;
  const { cookie } = document;
  if (last?.cookies !== cookie) {
    let userId: string | null = null;
    try {
      userId = readUserId(cookie);
    } catch {
      // A broken cookie is nobody's session
    }
    last = { cookies: cookie, userId };
  }
  return last!.userId;
}

/**
 * The same, but checked by the server. Null means signed out for sure: when the server cannot be
 * reached nobody has to sign in again, and what the page loads next says that it failed.
 */
export async function checkSignedIn(auth: Pick<SupabaseClient['auth'], 'getUser'>): Promise<string | null> {
  const { data, error } = await auth.getUser();
  if (data.user) return data.user.id;
  const unreachable = isAuthRetryableFetchError(error) || Number(error?.status) >= 429;
  return unreachable ? signedInUserId() : null;
}
