'use client';

import { useEffect, useState, useTransition, type MouseEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Code2, LogOut, LayoutDashboard, Shield, User, CalendarDays } from 'lucide-react';
import type { UserRole } from '@/lib/types';
import DarkModeToggle from '@/components/DarkModeToggle';
import { toast } from '@/components/Toast';
import SlidingPill from '@/components/motion/SlidingPill';
import { clearDashboardCache } from '@/lib/dashboardCache';
import { getPageCache, setPageCache } from '@/lib/pageCache';
import { signedInUserId } from '@/lib/signedInUser';

interface Viewer {
  fullName: string;
  role: UserRole | string;
}

const PILL_STYLE = 'bg-white dark:bg-surface-700/90 shadow-sm ring-1 ring-surface-200/80 dark:ring-surface-600/60';

/**
 * Leave the props out while a page is still loading: the bar then shows whoever was
 * signed in on the previous page, so it never disappears between tabs.
 */
export default function Navbar({ fullName, role }: Partial<Viewer>) {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();

  const viewer: Viewer | null = fullName ? { fullName, role: role || 'user' } : getPageCache<Viewer>('viewer');
  useEffect(() => {
    if (fullName) setPageCache<Viewer>('viewer', { fullName, role: role || 'user' });
  }, [fullName, role]);

  // This page belongs to whoever opened it. Another tab, or the browser's Back button after
  // someone else signed in, can leave it on screen for the next person.
  useEffect(() => {
    const openedBy = signedInUserId();
    if (!openedBy) return;
    const check = () => {
      if (document.visibilityState === 'hidden' || signedInUserId() === openedBy) return;
      document.body.style.visibility = 'hidden';
      window.location.reload();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, []);

  // The clicked tab lights up at once. When the page change ends, wherever it led, the real address decides.
  const [target, setTarget] = useState<string | null>(null);
  const [changingPage, startPageChange] = useTransition();
  const isAt = (href: string) => pathname === href || Boolean(pathname?.startsWith(`${href}/`));

  const follow = (href: string) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setTarget(href);
    startPageChange(() => router.push(href));
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error && signedInUserId()) {
      // Without a connection the session stays, and the next person would be in this account
      toast.error('You Are Still Signed In', 'The server could not be reached. Please try again.');
      return;
    }
    clearDashboardCache();
    router.push('/login');
  };

  const roleLabel = viewer?.role === 'common_mentor' ? 'Common Mentor' : viewer?.role;
  const roleBadgeStyle =
    viewer?.role === 'admin'
      ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80'
      : viewer?.role === 'common_mentor'
      ? 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800/80'
      : 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-950/60 dark:text-brand-300 dark:border-brand-800/80';

  const navItems = [
    ...(viewer?.role === 'admin' || isAt('/admin')
      ? [{ href: '/admin', label: 'Admin', icon: Shield }]
      : []),
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/contests', label: 'Contest Calendar', icon: CalendarDays },
    { href: '/profile', label: 'Profile', icon: User },
  ];
  const here = navItems.find((item) => isAt(item.href))?.href ?? null;
  const activeHref = changingPage && target ? target : here;
  const home = viewer?.role === 'admin' ? '/admin' : '/dashboard';

  const renderNavLinks = (compact = false) =>
    navItems.map((item) => {
      const Icon = item.icon;
      const isActive = item.href === activeHref;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={follow(item.href)}
          data-active={isActive}
          aria-current={item.href === here ? 'page' : undefined}
          className={`relative z-[1] inline-flex items-center gap-1.5 ${
            compact ? 'px-2.5' : 'px-3'
          } py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors duration-200 active:scale-[0.97] ${
            isActive
              ? 'text-brand-600 dark:text-white'
              : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          {item.label}
        </Link>
      );
    });

  return (
    <nav className="sticky top-0 z-50 glass-card border-b border-surface-200/70 dark:border-surface-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: Logo + Nav Links */}
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href={home}
              onClick={follow(home)}
              className="flex items-center gap-3 cursor-pointer group shrink-0"
            >
              <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-md shadow-brand-500/20 group-hover:scale-105 group-hover:shadow-brand-500/35 transition-all duration-200">
                <Code2 className="w-5 h-5 text-white" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold gradient-text">OCD</span>
                {viewer ? (
                  <span className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${roleBadgeStyle}`}>
                    {roleLabel}
                  </span>
                ) : (
                  <span className="hidden sm:block w-12 h-5 skeleton rounded-md" />
                )}
              </div>
            </Link>

            {/* Quick Navigation Pills */}
            <div className="relative hidden md:flex items-center gap-1 bg-surface-100/80 dark:bg-surface-850/90 p-1 rounded-xl border border-surface-200/70 dark:border-surface-800">
              <SlidingPill id="nav" activeKey={activeHref} className={`inset-y-1 rounded-lg ${PILL_STYLE}`} />
              {renderNavLinks(false)}
            </div>
          </div>

          {/* Right side */}
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            {viewer ? (
              <div className="hidden sm:block text-right">
                <p className="text-sm font-semibold text-surface-900 dark:text-surface-100 leading-tight">{viewer.fullName}</p>
                <p className="text-[11px] text-surface-500 dark:text-surface-400 capitalize">{roleLabel}</p>
              </div>
            ) : (
              <div className="hidden sm:flex flex-col items-end gap-1.5">
                <span className="w-24 h-3.5 skeleton" />
                <span className="w-12 h-2.5 skeleton" />
              </div>
            )}
            <DarkModeToggle />
            <Link
              href="/profile"
              onClick={follow('/profile')}
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-white font-bold text-sm shadow-md hover:shadow-lg hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer ring-2 ring-transparent hover:ring-brand-400/30"
              title="View Profile"
              aria-label="View Profile"
            >
              {viewer?.fullName.charAt(0).toUpperCase()}
            </Link>
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl text-surface-500 dark:text-surface-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-95 transition-all duration-200"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Navigation Pills */}
        <div className="relative flex md:hidden items-center gap-1 pb-2.5 overflow-x-auto scrollbar-none">
          <SlidingPill id="nav-mobile" activeKey={activeHref} className={`top-0 bottom-2.5 rounded-lg ${PILL_STYLE}`} />
          {renderNavLinks(true)}
        </div>
      </div>
    </nav>
  );
}
