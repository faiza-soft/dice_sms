'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Avatar } from '../Avatar';
import { Logo } from './Logo';

const NAV_LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/api', label: 'API' },
  { href: '/blog', label: 'Blog' },
];

interface CurrentUser {
  email: string;
  role: 'user' | 'staff' | 'admin';
}

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUser(data ? { email: data.email, role: data.role } : null))
      .catch(() => setUser(null));
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 border-b border-white/10 bg-slate-950 px-6 transition-all duration-300 ${
        scrolled ? 'py-3 shadow-lg shadow-black/20' : 'py-4'
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-white">
          <Logo size={44} />
          <span className="text-lg">DiceSMS</span>
        </Link>
        <nav className="flex items-center gap-5 text-sm text-slate-400">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="hidden hover:text-white md:inline">
              {link.label}
            </Link>
          ))}
          {user ? (
            <Link
              href={user.role === 'admin' || user.role === 'staff' ? '/admin' : '/dashboard'}
              title={user.email}
              className="flex items-center gap-2 rounded-lg p-1 hover:bg-white/5"
            >
              <Avatar name={user.email} size={32} />
            </Link>
          ) : (
            <>
              <Link href="/login" className="hover:text-white">
                Log in
              </Link>
              <Link
                href="/signup"
                className="rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-3.5 py-2 font-medium text-white shadow-md shadow-cyan-500/20 transition-shadow hover:shadow-lg hover:shadow-cyan-500/30"
              >
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
