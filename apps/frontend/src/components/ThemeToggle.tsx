'use client';

import { useSyncExternalStore } from 'react';
import { MoonIcon, SunIcon } from './icons';
import { useTheme } from './ThemeProvider';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

function getIsDark() {
  return document.documentElement.classList.contains('dark');
}

/**
 * A single icon button that toggles directly between light and dark on
 * click — no dropdown. Reads the actually-applied `dark` class on <html>
 * (via useSyncExternalStore, not just the raw `theme` value) so it shows
 * the right icon even for anyone still on the 'system' default, whose
 * displayed theme depends on their OS preference rather than an explicit
 * choice. getServerSnapshot returns false since the server can't know the
 * class the anti-flash script sets client-side before hydration.
 */
export function ThemeToggle() {
  const { setTheme } = useTheme();
  const isDark = useSyncExternalStore(subscribe, getIsDark, () => false);

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="flex shrink-0 items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
    >
      {isDark ? <MoonIcon width={15} height={15} /> : <SunIcon width={15} height={15} />}
    </button>
  );
}
