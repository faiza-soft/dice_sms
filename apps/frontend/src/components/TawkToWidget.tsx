'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

interface MeResponse {
  email?: string | null;
  fullName?: string | null;
  backupPhone?: string | null;
}

declare global {
  interface Window {
    Tawk_API?: {
      visitor?: Record<string, string>;
      onLoad?: () => void;
      hideWidget?: () => void;
      showWidget?: () => void;
      [key: string]: unknown;
    };
    Tawk_LoadStart?: Date;
  }
}

const ADMIN_PATH_PREFIX = '/admin';

/**
 * Tawk.to renders its own floating widget at bottom-right once this loads —
 * FloatingTelegramButton sits directly above it (bottom-24) to avoid the two
 * stacking on top of each other in the same corner.
 *
 * Pre-chat form prefill: Tawk.to reads `window.Tawk_API.visitor` at load
 * time to pre-fill the name/email fields a visitor would otherwise have to
 * type before chatting — but that has to be set *before* the embed script
 * runs, and the logged-in user's name/email/phone can only be known after
 * an async /api/me fetch. So, unlike a static next/script tag, the embed
 * script itself is only inserted once that fetch settles (success or not —
 * an anonymous/logged-out visitor on a public page just gets the normal
 * empty pre-chat form, same as today).
 *
 * Mounted once in the root layout (not per route group) — Tawk.to inserts
 * its widget directly into document.body, outside React's render tree, so
 * it survives client-side navigation regardless of which layout is active.
 * Hidden on /admin/* via Tawk_API.hideWidget()/showWidget() (the officially
 * documented toggle — https://developer.tawk.to/jsapi/) rather than by
 * conditionally rendering this component, since removing it from the tree
 * wouldn't remove the widget Tawk already inserted.
 *
 * Both ids come from env — get them from the tawk.to dashboard:
 * Administration > Channels > Chat Widget. Neither is secret (the embed URL
 * is meant to sit in public page source, same as any Tawk.to site on the
 * internet), but env keeps them out of source control churn and lets each
 * environment point at its own widget. Silently does nothing when either is
 * unset, matching how other optional integrations in this codebase degrade
 * (Cloudinary, Sentry) rather than crashing the page.
 */
export function TawkToWidget() {
  const pathname = usePathname();

  // Load-once: fetches the visitor's info and inserts the embed script.
  useEffect(() => {
    const propertyId = process.env.NEXT_PUBLIC_TAWKTO_PROPERTY_ID;
    const widgetId = process.env.NEXT_PUBLIC_TAWKTO_WIDGET_ID;
    if (!propertyId || !widgetId) return;
    // Already loaded (e.g. React Strict Mode's double-invoked effect in dev)
    // — never insert a second copy of the embed script.
    if (document.getElementById('tawkto')) return;

    let cancelled = false;

    async function loadWidget() {
      let visitor: Record<string, string> | undefined;
      try {
        const res = await fetch('/api/me', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as MeResponse;
          const fields: Record<string, string> = {};
          if (data.fullName) fields.name = data.fullName;
          if (data.email) fields.email = data.email;
          if (data.backupPhone) fields.phone = data.backupPhone;
          if (Object.keys(fields).length > 0) visitor = fields;
        }
      } catch {
        // Not logged in, or the request failed — chat still works, just
        // without a pre-filled name/email/phone (the normal anonymous form).
      }
      // Unmounted (route changed) while the fetch was in flight, or a
      // second effect run already won — don't insert a stale/duplicate script.
      if (cancelled || document.getElementById('tawkto')) return;

      window.Tawk_API = window.Tawk_API || {};
      if (visitor) window.Tawk_API.visitor = visitor;
      window.Tawk_LoadStart = new Date();
      // Covers landing directly on an /admin/* URL (full load, not a
      // client-side nav) — the pathname-effect below only fires on
      // navigation, and hideWidget() isn't callable until onLoad anyway.
      window.Tawk_API.onLoad = () => {
        if (window.location.pathname.startsWith(ADMIN_PATH_PREFIX)) {
          window.Tawk_API?.hideWidget?.();
        }
      };

      const s1 = document.createElement('script');
      const s0 = document.getElementsByTagName('script')[0];
      s1.id = 'tawkto';
      s1.async = true;
      s1.src = `https://embed.tawk.to/${propertyId}/${widgetId}`;
      s1.charset = 'UTF-8';
      s1.setAttribute('crossorigin', '*');
      s0?.parentNode?.insertBefore(s1, s0);
    }

    loadWidget();
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-evaluated on every client-side route change — covers navigating
  // into/out of /admin/* after the widget is already loaded and ready.
  useEffect(() => {
    const api = window.Tawk_API;
    if (!api?.hideWidget || !api.showWidget) return; // not ready yet — onLoad above handles the initial state
    if (pathname?.startsWith(ADMIN_PATH_PREFIX)) {
      api.hideWidget();
    } else {
      api.showWidget();
    }
  }, [pathname]);

  return null;
}
