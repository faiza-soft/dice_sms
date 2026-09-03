'use client';

import Script from 'next/script';
import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

interface GoogleCredentialResponse {
  credential: string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
          }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

/**
 * Handles both login and signup — the backend's /auth/google finds-or-creates
 * the account by the Google-verified email, so one button covers both pages.
 * Hidden entirely when NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't set (no Google
 * Cloud OAuth client configured yet).
 *
 * The signup page passes its referral-code field down as `referralCode` so a
 * Google signup credits the referrer too — without it, choosing Google over
 * the email form silently dropped the referral. The login page passes
 * nothing: the backend ignores a code unless the call actually creates an
 * account.
 */
export function GoogleSignInButton({ referralCode }: { referralCode?: string } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const buttonRef = useRef<HTMLDivElement>(null);
  // Read through a ref inside handleCredential — Google's callback is
  // registered once at initialize() and would otherwise close over whatever
  // the code field held on first render, not what the user actually typed.
  const referralCodeRef = useRef(referralCode);
  useEffect(() => {
    referralCodeRef.current = referralCode;
  }, [referralCode]);

  async function handleCredential(response: GoogleCredentialResponse) {
    const code = referralCodeRef.current?.trim();
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: response.credential, ...(code ? { referralCode: code } : {}) }),
    });
    if (!res.ok) return;
    const data = await res.json();
    const isAdminArea = data.user?.role === 'admin' || data.user?.role === 'staff';
    const fallback = isAdminArea ? '/admin' : '/dashboard';
    const redirect = searchParams.get('redirect');
    const redirectAllowed = redirect && (isAdminArea ? redirect.startsWith('/admin') : !redirect.startsWith('/admin'));
    router.push(redirectAllowed ? redirect : fallback);
  }

  function initialize() {
    if (!GOOGLE_CLIENT_ID || !window.google || !buttonRef.current) return;
    window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleCredential });
    window.google.accounts.id.renderButton(buttonRef.current, {
      theme: 'outline',
      size: 'large',
      shape: 'rectangular',
      width: '320',
    });
  }

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <div>
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={initialize} />
      <div ref={buttonRef} className="flex justify-center" />
    </div>
  );
}
