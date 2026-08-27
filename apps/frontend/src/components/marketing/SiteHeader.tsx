'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Logo } from './Logo';

const NAV_LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/api', label: 'API' },
  { href: '/blog', label: 'Blog' },
];

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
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
          <Link href="/login" className="hover:text-white">
            Log in
          </Link>
          <Link
            href="/signup"
            className="rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-3.5 py-2 font-medium text-white shadow-md shadow-cyan-500/20 transition-shadow hover:shadow-lg hover:shadow-cyan-500/30"
          >
            Sign up
          </Link>
        </nav>
      </div>
    </header>
  );
}
