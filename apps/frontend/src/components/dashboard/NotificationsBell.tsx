'use client';

import { useEffect, useState } from 'react';
import { BellIcon } from '../icons';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

const POLL_MS = 20_000;

/**
 * Was a dead button with no data behind it — GET /notifications/* (new)
 * backs this now. Self-contained (own poll interval) rather than a shared
 * Zustand store like rentals/wallet — this is the only consumer, so the
 * extra machinery those two need for multiple simultaneous subscribers
 * doesn't apply here.
 */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  async function fetchUnreadCount() {
    try {
      const res = await fetch('/api/notifications/unread-count', { cache: 'no-store' });
      if (res.ok) setUnreadCount((await res.json()).count);
    } catch {
      // transient network error — keep showing the last known count
    }
  }

  async function fetchList() {
    try {
      const res = await fetch('/api/notifications?limit=10', { cache: 'no-store' });
      if (res.ok) setItems((await res.json()).items);
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    // fetch-on-mount-then-poll is this codebase's established pattern (e.g.
    // AdminServicesClient.tsx's fetchList) — the rule has no clean escape
    // hatch for "poll immediately, not just on an interval" without a
    // first-paint race, so this stays consistent with that precedent.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, POLL_MS);
    return () => clearInterval(interval);
  }, []);

  async function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next && !loaded) await fetchList();
  }

  async function handleMarkAllRead() {
    const previousItems = items;
    const previousUnreadCount = unreadCount;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now }))); // optimistic
    setUnreadCount(0);
    try {
      const res = await fetch('/api/notifications/read-all', { method: 'PATCH' });
      if (!res.ok) {
        setItems(previousItems);
        setUnreadCount(previousUnreadCount);
      }
    } catch {
      setItems(previousItems);
      setUnreadCount(previousUnreadCount);
    }
  }

  async function handleItemClick(item: NotificationItem) {
    if (item.readAt) return;
    const previousItems = items;
    const previousUnreadCount = unreadCount;
    setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      const res = await fetch(`/api/notifications/${item.id}/read`, { method: 'PATCH' });
      if (!res.ok) {
        setItems(previousItems);
        setUnreadCount(previousUnreadCount);
      }
    } catch {
      setItems(previousItems);
      setUnreadCount(previousUnreadCount);
    }
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        className="relative hidden shrink-0 rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 sm:block dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <BellIcon width={18} height={18} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10 cursor-pointer" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between px-2 py-1.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Notifications</p>
              {unreadCount > 0 && (
                <button type="button" onClick={handleMarkAllRead} className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto">
              {items.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm text-slate-400 dark:text-slate-500">No notifications yet.</p>
              ) : (
                items.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => handleItemClick(n)}
                    className={`block w-full rounded-lg px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 ${!n.readAt ? 'bg-indigo-50/60 dark:bg-indigo-500/10' : ''}`}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {!n.readAt && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />}
                      {n.title}
                    </span>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{n.body}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500" suppressHydrationWarning>
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
