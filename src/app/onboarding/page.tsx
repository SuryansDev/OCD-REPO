'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import LogoLoader from '@/components/motion/LogoLoader';
import { Code2, CheckCircle2, Loader2, ArrowRight, LogOut, ShieldCheck, AlertCircle } from 'lucide-react';
import { cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle, isWrongLink } from '@/lib/handles';
import { hasAtCoderField } from '@/lib/judge';
import DarkModeToggle from '@/components/DarkModeToggle';
import { clearDashboardCache } from '@/lib/dashboardCache';
import { saveProfile } from './saveProfile';

export default function OnboardingPage() {
  const [user, setUser] = useState<any>(null);
  const [formData, setFormData] = useState({
    roll_number: '',
    year: '',
    branch: '',
    contact_number: '',
    cf_handle: '',
    lc_handle: '',
    atcoder_handle: '',
  });
  // The column is missing until its migration has been run
  const [hasAtCoder, setHasAtCoder] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    async function loadUser() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }

      // Check if profile is already complete
      const { data: profile, error: profileError } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      // Without an answer nobody knows whether this is a new student
      if (profileError) {
        setLoadFailed(true);
        setLoading(false);
        return;
      }

      if (profile?.role === 'admin') {
        router.push('/admin');
        return;
      }

      // Somebody from outside is fine once an admin has let them in
      const email = user.email?.toLowerCase().trim() || '';
      if (!email.endsWith('@nitkkr.ac.in') && profile?.approval_status !== 'approved') {
        await supabase.auth.signOut();
        clearDashboardCache();
        router.push(`/login?error=${encodeURIComponent('Only official @nitkkr.ac.in college Google accounts are allowed.')}`);
        return;
      }

      if (profile && profile.roll_number && profile.year) {
        if (profile.approval_status === 'approved') {
          router.push('/dashboard');
        } else {
          router.push('/pending');
        }
        return;
      }

      setUser(user);

      // Pre-fill if partial data exists
      if (profile) {
        setFormData({
          roll_number: profile.roll_number || '',
          year: profile.year || '',
          branch: profile.branch || '',
          contact_number: profile.contact_number || '',
          cf_handle: profile.cf_handle || '',
          lc_handle: profile.lc_handle || '',
          atcoder_handle: profile.atcoder_handle || '',
        });
        setHasAtCoder(hasAtCoderField(profile));
      }

      setLoading(false);
    }

    loadUser();
  }, [supabase, router]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const wrong = [
      ['Codeforces', formData.cf_handle, cleanCodeforcesHandle],
      ['LeetCode', formData.lc_handle, cleanLeetCodeHandle],
      ['AtCoder', formData.atcoder_handle, cleanAtCoderHandle],
    ].find(([, text, clean]) => isWrongLink(text as string, (clean as typeof cleanCodeforcesHandle)(text as string)));
    if (wrong) {
      setError(`That is not the link of a ${wrong[0]} profile. Enter your username instead.`);
      return;
    }
    setSaving(true);
    setError(null);

    const problem = await saveProfile(supabase, user, {
      roll_number: formData.roll_number.trim(),
      year: formData.year,
      branch: formData.branch,
      contact_number: formData.contact_number.trim(),
      cf_handle: cleanCodeforcesHandle(formData.cf_handle) || formData.cf_handle.trim(),
      lc_handle: cleanLeetCodeHandle(formData.lc_handle) || formData.lc_handle.trim(),
      ...(hasAtCoder ? { atcoder_handle: cleanAtCoderHandle(formData.atcoder_handle) || null } : {}),
    });

    if (problem) {
      setError(problem);
      setSaving(false);
      return;
    }

    router.push('/pending');
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    clearDashboardCache();
    router.push('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950 transition-colors duration-150">
        <LogoLoader label="Getting your account ready…" />
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-surface-50 dark:bg-surface-950 transition-colors duration-150">
        <div className="glass-card rounded-3xl p-8 max-w-md w-full text-center">
          <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">Your account could not be loaded</h1>
          <p className="text-surface-500 dark:text-surface-400 text-sm mt-2 mb-6">Nothing is wrong with it. Please try again in a moment.</p>
          <button type="button" onClick={() => window.location.reload()} className="btn-primary w-full">Try again</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden py-12 px-4 bg-surface-50 dark:bg-surface-950 transition-colors duration-150">
      {/* Top right dark mode toggle */}
      <div className="absolute top-4 right-4 z-20">
        <DarkModeToggle />
      </div>

      <div className="absolute inset-0 bg-gradient-to-br from-surface-50 via-brand-50 to-surface-100 dark:from-surface-950 dark:via-surface-900 dark:to-surface-950" />
      <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-brand-200/30 dark:bg-brand-900/20 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2 animate-pulse-slow" />
      <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-brand-300/20 dark:bg-brand-800/15 rounded-full blur-3xl translate-x-1/3 translate-y-1/3 animate-pulse-slow" />

      <div className="relative z-10 w-full max-w-2xl mx-auto animate-fade-in">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-xl shadow-brand-500/30 mb-4">
            <Code2 className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold gradient-text">Complete Your Profile</h1>
          <p className="text-surface-500 dark:text-surface-400 text-sm mt-1">
            One quick step to set up your coding profile and request mentor assignment
          </p>
        </div>

        <div className="glass-card rounded-3xl p-8">
          {/* Verified Google Badge */}
          <div className="mb-6 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
                    College Google ID Verified
                  </span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="text-sm font-semibold text-surface-900 dark:text-surface-100 mt-0.5">
                  {user?.user_metadata?.full_name || user?.user_metadata?.name || 'Student'}
                  <span className="text-surface-500 dark:text-surface-400 font-normal ml-2">({user?.email})</span>
                </div>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              title="Sign out and switch account"
              className="text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:hover:text-surface-200 p-2 rounded-lg hover:bg-emerald-100/60 dark:hover:bg-emerald-900/50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-surface-800 dark:text-surface-200 uppercase tracking-wider">
                  Roll Number *
                </label>
                <input
                  name="roll_number"
                  type="text"
                  value={formData.roll_number}
                  onChange={handleChange}
                  required
                  pattern="^[A-Za-z0-9]+$"
                  title="Alphanumeric only, no spaces or special characters"
                  className="input-field"
                  placeholder="e.g. 21BCE100"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-surface-800 dark:text-surface-200 uppercase tracking-wider">
                  Academic Year *
                </label>
                <select
                  name="year"
                  value={formData.year}
                  onChange={handleChange}
                  required
                  className="input-field"
                >
                  <option value="" disabled>Select Year</option>
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                  <option value="4">4th Year</option>
                  <option value="Alumni">Alumni</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-surface-800 dark:text-surface-200 uppercase tracking-wider">
                  Branch / Department *
                </label>
                <select
                  name="branch"
                  value={formData.branch}
                  onChange={handleChange}
                  required
                  className="input-field"
                >
                  <option value="" disabled>Select Branch</option>
                  <option value="CSE">Computer Science (CSE)</option>
                  <option value="IT">Information Technology (IT)</option>
                  <option value="ECE">Electronics (ECE)</option>
                  <option value="EE">Electrical (EE)</option>
                  <option value="ME">Mechanical (ME)</option>
                  <option value="CE">Civil (CE)</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-surface-800 dark:text-surface-200 uppercase tracking-wider">
                  Contact Number (WhatsApp) *
                </label>
                <input
                  name="contact_number"
                  type="tel"
                  value={formData.contact_number}
                  onChange={handleChange}
                  required
                  pattern="^\d{10}$"
                  title="Must be exactly 10 digits"
                  className="input-field"
                  placeholder="e.g. 9876543210"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-surface-800 dark:text-surface-200 uppercase tracking-wider">
                  Codeforces Handle *
                </label>
                <input
                  name="cf_handle"
                  type="text"
                  value={formData.cf_handle}
                  onChange={handleChange}
                  required
                  className="input-field"
                  placeholder="e.g. tourist or profile link"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-surface-800 dark:text-surface-200 uppercase tracking-wider">
                  LeetCode Handle *
                </label>
                <input
                  name="lc_handle"
                  type="text"
                  value={formData.lc_handle}
                  onChange={handleChange}
                  required
                  className="input-field"
                  placeholder="e.g. neetcode or profile link"
                />
              </div>

              {hasAtCoder && (
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="atcoder_handle" className="text-xs font-semibold text-surface-800 dark:text-surface-200 uppercase tracking-wider">
                    AtCoder Username (Optional)
                  </label>
                  <input
                    id="atcoder_handle"
                    name="atcoder_handle"
                    type="text"
                    value={formData.atcoder_handle}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="e.g. tourist or profile link"
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-800/60 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Important:</strong> Please ensure your <strong>LeetCode profile &amp; submissions</strong> are set to <strong>Public</strong> in your LeetCode Privacy settings so your stats and tasks can sync automatically.
              </p>
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="btn-primary w-full mt-6"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              {saving ? 'Saving Profile…' : 'Submit for Admin Approval'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
