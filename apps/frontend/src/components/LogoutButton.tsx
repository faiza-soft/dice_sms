'use client';

import { useRouter } from 'next/navigation';

export function LogoutButton() {
  const router = useRouter();

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // best-effort — still leave the page even if the network call failed
    } finally {
      router.push('/login');
    }
  }

  return (
    <button onClick={handleLogout} className="block text-left text-white/60 hover:text-white">
      Log out
    </button>
  );
}
