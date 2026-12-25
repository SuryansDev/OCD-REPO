'use client';

import type { CSSProperties } from 'react';
import { useTheme } from '@/components/ThemeProvider';
import { toast } from '@/components/Toast';
import LeaderboardPreview from './settings/LeaderboardPreview';
import SettingRow, { settingLabel } from './settings/SettingRow';
import ThemePicker from './settings/ThemePicker';
import PanelHeader from './ui/PanelHeader';

interface PreferencesTabProps {
  showRatingColors: boolean;
  onRatingColorsChange: (enabled: boolean) => void;
}

export default function PreferencesTab({ showRatingColors, onRatingColorsChange }: PreferencesTabProps) {
  const { theme, resolvedTheme } = useTheme();

  const toggleRatingColors = () => {
    const next = !showRatingColors;
    onRatingColorsChange(next);
    toast.info(
      'Preference Updated',
      next ? 'Rating colors enabled for leaderboard handles and banners.' : 'Rating colors disabled (clean monochrome default restored).'
    );
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
      <section className="panel rise flex flex-col px-4 pt-4 sm:px-5 sm:pt-5 lg:col-span-8">
        <PanelHeader title="Display preferences" sub="Your own appearance and leaderboard settings, saved on this device." className="pb-4" />

        <SettingRow
          label={<h3 id="color-theme" className={settingLabel}>Color theme</h3>}
          help={theme === 'system' ? `Following your device, which is set to ${resolvedTheme}.` : 'Light, dark, or whatever your device is set to.'}
        >
          <ThemePicker labelledBy="color-theme" />
        </SettingRow>

        <SettingRow label={<h3 id="rating-colors" className={settingLabel}>Codeforces rating colors in the leaderboard</h3>}>
          <div className="flex items-start justify-between gap-6">
            <p id="rating-colors-help" className="max-w-[58ch] text-[13px] leading-5 text-surface-500 dark:text-surface-400">
              Colors names and ranking banners by Codeforces contest rating tier (Newbie, Pupil, Specialist, Expert, Master, Grandmaster). Off by default.
            </p>
            <div className="flex shrink-0 items-center gap-2.5">
              <span aria-hidden="true" className={`text-[13px] font-medium leading-5 ${showRatingColors ? 'text-surface-900 dark:text-surface-100' : 'text-surface-500 dark:text-surface-400'}`}>
                {showRatingColors ? 'On' : 'Off'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={showRatingColors}
                aria-labelledby="rating-colors"
                aria-describedby="rating-colors-help"
                onClick={toggleRatingColors}
                className={`relative h-6 w-10 rounded-full transition-colors duration-200 after:absolute after:-inset-2.5 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-surface-900 ${
                  showRatingColors ? 'bg-brand-600' : 'bg-surface-400 dark:bg-surface-600'
                }`}
              >
                <span className={`absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.3)] transition-transform duration-300 ease-spring ${showRatingColors ? 'translate-x-4' : ''}`} />
              </button>
            </div>
          </div>
        </SettingRow>
      </section>

      <section className="panel rise flex flex-col p-4 sm:p-5 lg:col-span-4" style={{ '--i': 1 } as CSSProperties}>
        <LeaderboardPreview colors={showRatingColors} />
      </section>
    </div>
  );
}
