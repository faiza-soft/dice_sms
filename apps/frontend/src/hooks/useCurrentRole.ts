'use client';

import { useEffect, useState } from 'react';

export type CurrentRole = 'user' | 'staff' | 'admin' | null;

/** null while loading — treat as "unknown", not "not admin", to avoid a flash of hidden controls before the real role is known. */
export function useCurrentRole(): CurrentRole {
  const [role, setRole] = useState<CurrentRole>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setRole(data?.role ?? null);
      })
      .catch(() => {
        if (!cancelled) setRole(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return role;
}
