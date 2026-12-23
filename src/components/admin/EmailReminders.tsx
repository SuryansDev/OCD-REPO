'use client';

import { useEffect, useState } from 'react';
import { toast } from '@/components/Toast';
import { AlertTriangle, Loader2, Mail, Send } from 'lucide-react';

interface EmailState {
  tableMissing: boolean;
  configured: boolean;
  years: { year: string; enabled: boolean; students: number }[];
}

const YEAR_NAMES: Record<string, string> = { '1': '1st Year', '2': '2nd Year', '3': '3rd Year', '4': '4th Year' };

async function call(method: string, body?: unknown) {
  const res = await fetch('/api/admin/email', {
    method,
    cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Please try again.');
  return data;
}

/** One switch per year for the evening streak email. Every switch starts off. */
export default function EmailReminders() {
  const [state, setState] = useState<EmailState | null>(null);
  const [loadError, setLoadError] = useState('');
  const [savingYear, setSavingYear] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    call('GET').then(setState).catch((e) => setLoadError(e.message));
  }, []);

  const toggle = async (year: string, enabled: boolean) => {
    setSavingYear(year);
    try {
      await call('PATCH', { year, enabled });
      setState((s) => s && { ...s, years: s.years.map((y) => (y.year === year ? { ...y, enabled } : y)) });
      toast.success(
        `${YEAR_NAMES[year]} Emails ${enabled ? 'On' : 'Off'}`,
        enabled ? 'They will get streak reminders from this evening.' : 'They will not get any more emails.'
      );
    } catch (e: any) {
      toast.error('Could Not Save', e.message);
    }
    setSavingYear(null);
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      toast.success('Test Sent', (await call('POST')).message);
    } catch (e: any) {
      toast.error('Test Failed', e.message);
    }
    setTesting(false);
  };

  const notice = state?.tableMissing
    ? 'Run supabase/add_sheets_and_reminders.sql in the Supabase SQL editor to use these switches.'
    : state && !state.configured
    ? 'No email account is connected, so nothing is sent even when a year is on. Set SMTP_USER and SMTP_PASS on the server.'
    : '';
  const enabled = state?.years.filter((y) => y.enabled) || [];

  return (
    <section className="mb-12">
      <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-surface-900 dark:text-surface-100">
        <Mail className="text-brand-500 w-5 h-5" /> Streak Reminder Emails
      </h2>

      <div className="card border-2 border-brand-200 dark:border-brand-900/80 bg-brand-50/30 dark:bg-brand-950/20 p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <p className="text-sm text-surface-600 dark:text-surface-300 leading-relaxed max-w-xl">
            At 8 PM, students whose streak ends at midnight get one email with their pending questions.{' '}
            <strong className="text-surface-900 dark:text-surface-100">
              {!state ? '' : enabled.length === 0 ? 'Nobody is being emailed right now.' : `On for ${enabled.map((y) => YEAR_NAMES[y.year]).join(', ')}.`}
            </strong>
          </p>
          <button
            type="button"
            onClick={sendTest}
            disabled={testing || !state?.configured}
            title={state?.configured ? 'Goes only to your own address' : 'Connect an email account first'}
            className="btn-secondary text-xs py-2 whitespace-nowrap self-start disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Send a test to me
          </button>
        </div>

        {(notice || loadError) && (
          <p className="mt-4 flex items-start gap-2 text-xs font-medium rounded-xl p-3 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800/70">
            <AlertTriangle className="w-4 h-4 shrink-0" /> {loadError || notice}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          {(state?.years || []).map(({ year, enabled: on, students }) => (
            <button
              key={year}
              type="button"
              role="switch"
              aria-checked={on}
              onClick={() => toggle(year, !on)}
              disabled={savingYear !== null || state?.tableMissing}
              className={`flex items-center justify-between gap-3 rounded-2xl p-4 text-left border transition-all duration-300 active:scale-[0.98] disabled:cursor-not-allowed ${
                on
                  ? 'bg-gradient-to-br from-brand-500 to-indigo-600 border-transparent text-white shadow-lg shadow-brand-500/30'
                  : 'bg-white dark:bg-surface-850 border-surface-200 dark:border-surface-700 text-surface-900 dark:text-surface-100 hover:border-brand-300 dark:hover:border-brand-700'
              } ${state?.tableMissing ? 'opacity-60' : ''}`}
            >
              <span>
                <span className="block text-sm font-bold">{YEAR_NAMES[year]}</span>
                <span className={`block text-xs mt-0.5 ${on ? 'text-white/85' : 'text-surface-500 dark:text-surface-400'}`}>
                  {students} {students === 1 ? 'student' : 'students'}, {on ? 'on' : 'off'}
                </span>
              </span>
              <span className={`relative w-11 h-6 rounded-full shrink-0 transition-colors duration-300 ${on ? 'bg-white/35' : 'bg-surface-300 dark:bg-surface-600'}`}>
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                    on ? 'translate-x-5' : ''
                  }`}
                >
                  {savingYear === year && <Loader2 className="w-3 h-3 animate-spin text-brand-600" />}
                </span>
              </span>
            </button>
          ))}
          {!state && !loadError && [1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-[74px]" />)}
        </div>
      </div>
    </section>
  );
}
