import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { readNextPath } from '../nextPath';

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value));
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Helper to preserve session cookies on all redirects
  const createRedirect = (pathOrUrl: string | URL) => {
    const redirectResponse = NextResponse.redirect(
      typeof pathOrUrl === 'string' ? new URL(pathOrUrl, request.url) : pathOrUrl
    );
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value, cookie);
    });
    return redirectResponse;
  };

  // Refresh the session — this keeps the user logged in
  const { data: { user } } = await supabase.auth.getUser();

  const isProtected = request.nextUrl.pathname.startsWith('/dashboard') ||
                      request.nextUrl.pathname.startsWith('/admin') ||
                      request.nextUrl.pathname.startsWith('/contests') ||
                      request.nextUrl.pathname.startsWith('/solve') ||
                      request.nextUrl.pathname.startsWith('/profile');

  if (isProtected && !user) {
    const next = readNextPath(request.nextUrl.pathname + request.nextUrl.search);
    return createRedirect(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  }

  if (user) {
    // Already signed in, for example in another tab
    const next = request.nextUrl.pathname === '/login' ? readNextPath(request.nextUrl.searchParams.get('next')) : null;

    // Only check DB if we are hitting a page route that needs it
    const isAppPage = request.nextUrl.pathname === '/' ||
                      request.nextUrl.pathname === '/login' ||
                      request.nextUrl.pathname === '/signup' ||
                      request.nextUrl.pathname === '/pending' ||
                      request.nextUrl.pathname === '/onboarding' ||
                      isProtected;

    if (isAppPage) {
      const { data: profile, error } = await supabase
        .from('users')
        .select('role, approval_status, roll_number, year')
        .eq('id', user.id)
        .maybeSingle();

      // Nobody knows who this is right now. The pages load their data from routes that check again
      if (error) {
        console.error('[Middleware] Could not read the profile:', error.message);
        return response;
      }

      // Admin routing
      if (profile?.role === 'admin') {
        if (request.nextUrl.pathname === '/login' || request.nextUrl.pathname === '/signup' || request.nextUrl.pathname === '/pending' || request.nextUrl.pathname === '/' || request.nextUrl.pathname === '/onboarding') {
          return createRedirect(next ?? '/admin');
        }
        return response;
      }

      // 1. Incomplete profile check (e.g. fresh Google OAuth sign-in)
      const isProfileIncomplete = !profile || !profile.roll_number || !profile.year;
      if (isProfileIncomplete) {
        if (request.nextUrl.pathname !== '/onboarding') {
          return createRedirect('/onboarding');
        }
        return response;
      }

      // 2. Already completed profile trying to visit /onboarding
      if (request.nextUrl.pathname === '/onboarding') {
        if (profile?.approval_status === 'approved') {
          return createRedirect('/dashboard');
        } else {
          return createRedirect('/pending');
        }
      }

      if (profile) {
        // Enforce approval status
        if (profile.approval_status !== 'approved') {
          // If not approved, force them to /pending
          if (request.nextUrl.pathname !== '/pending') {
            return createRedirect('/pending');
          }
        } else {
          // They are approved. Let's redirect if they are on auth/pending pages
          if (request.nextUrl.pathname === '/login' || request.nextUrl.pathname === '/signup' || request.nextUrl.pathname === '/pending' || request.nextUrl.pathname === '/') {
            return createRedirect(next ?? '/dashboard');
          }
          
          // Role-based protection: non-admins cannot access /admin
          if (request.nextUrl.pathname.startsWith('/admin')) {
            return createRedirect('/dashboard');
          }
        }
      }
    }
  }

  return response;
}
