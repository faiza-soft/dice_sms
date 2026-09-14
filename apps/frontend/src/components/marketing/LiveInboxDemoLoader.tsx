'use client';

import dynamic from 'next/dynamic';
import { LiveInboxSkeleton } from './LiveInboxSkeleton';

/**
 * `next/dynamic`'s `ssr: false` option is only valid from inside a Client
 * Component — page.tsx (the homepage) is a Server Component, so the
 * dynamic import has to live in this small dedicated wrapper instead of
 * inline there.
 */
export const LiveInboxDemo = dynamic(
  () => import('./LiveInboxDemo').then((m) => m.LiveInboxDemo),
  { ssr: false, loading: () => <LiveInboxSkeleton /> },
);
