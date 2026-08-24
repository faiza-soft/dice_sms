'use client';

import { useRouter } from 'next/navigation';

export function LogoutButton() {
  const router = useRouter();

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  return (
    <button onClick={handleLogout} className="block text-left text-white/60 hover:text-white">
      Log out
    </button>
  );
}
