'use client';

import { MonitorIcon, MoonIcon, SunIcon } from './icons';
import { useTheme, type Theme } from './ThemeProvider';

const OPTIONS: { value: Theme; label: string; Icon: typeof SunIcon }[] = [
  { value: 'light', label: 'Light', Icon: SunIcon },
  { value: 'dark', label: 'Dark', Icon: MoonIcon },
  { value: 'system', label: 'System', Icon: MonitorIcon },
];

/**
 * A visible 3-way segmented control (not a dropdown) — matches the same
 * pill-toggle pattern already used for Short/Long Term in RentNumberButton
 * (bordered pill, active option filled solid indigo) rather than
 * introducing a second, dropdown-based interaction pattern into the navbar.
 * Every option is always one click away, so there's no open/close state,
 * no click-outside overlay, and no z-index/positioning to get wrong.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          onClick={() => setTheme(value)}
          title={label}
          aria-label={label}
          aria-pressed={theme === value}
          className={`flex items-center justify-center rounded-md p-1.5 transition-colors ${
            theme === value
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
          }`}
        >
          <Icon width={15} height={15} />
        </button>
      ))}
    </div>
  );
}
