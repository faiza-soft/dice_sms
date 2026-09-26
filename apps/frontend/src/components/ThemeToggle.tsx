'use client';

import { useState } from 'react';
import { CheckIcon, ChevronDownIcon, MoonIcon, SunIcon } from './icons';
import { useTheme, type Theme } from './ThemeProvider';

// 'system' stays a valid stored/default Theme value (ThemeProvider still
// auto-matches the OS theme for anyone who hasn't picked one) — it's just
// no longer offered as something to explicitly pick here.
const OPTIONS: { value: Theme; label: string; Icon: typeof SunIcon }[] = [
  { value: 'light', label: 'Light', Icon: SunIcon },
  { value: 'dark', label: 'Dark', Icon: MoonIcon },
];

/**
 * A single icon button (showing the active theme's own icon) that opens a
 * dropdown of the three options on click — same open/close + click-outside
 * pattern as the account menus in TopBar/AdminTopBar, rather than the
 * always-visible 3-way segmented control this replaced.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ActiveIcon = OPTIONS.find((o) => o.value === theme)?.Icon ?? SunIcon;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Change theme"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-1 rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <ActiveIcon width={15} height={15} />
        <ChevronDownIcon width={12} height={12} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10 cursor-pointer" onClick={() => setOpen(false)} />
          <div className="absolute left-0 z-20 mt-2 flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {OPTIONS.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setTheme(value);
                  setOpen(false);
                }}
                title={label}
                aria-label={label}
                aria-pressed={theme === value}
                className={`relative flex items-center justify-center rounded-lg p-2 ${
                  theme === value
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <Icon width={15} height={15} />
                {theme === value && (
                  <CheckIcon
                    width={9}
                    height={9}
                    className="absolute -bottom-1 -right-1 rounded-full bg-white text-indigo-600 dark:bg-slate-900"
                  />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
