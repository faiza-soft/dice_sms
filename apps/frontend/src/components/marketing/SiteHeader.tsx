'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Avatar } from '../Avatar';
import { Logo } from './Logo';
import { MenuIcon, XIcon } from '../icons';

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
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu on every route change so it never stays open
  // across a navigation. Adjusted during render (React's documented pattern
  // for resetting state when a prop changes) rather than in an effect, so
  // it commits before the stale menu ever paints.
  const [menuOpenForPathname, setMenuOpenForPathname] = useState(pathname);
  if (pathname !== menuOpenForPathname) {
    setMenuOpenForPathname(pathname);
    setMenuOpen(false);
  }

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
      className={`sticky top-0 z-40 border-b border-white/10 bg-slate-950 px-4 transition-all duration-300 sm:px-6 ${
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
          <div className="hidden items-center gap-5 md:flex">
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
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/5 md:hidden"
          >
            {menuOpen ? <XIcon width={22} height={22} /> : <MenuIcon width={22} height={22} />}
          </button>
        </nav>
      </div>

      {/* Mobile nav drawer — plain-flow dropdown under the header, md:hidden. */}
      {menuOpen && (
        <div className="mx-auto mt-4 flex max-w-6xl flex-col gap-1 border-t border-white/10 pt-4 pb-2 md:hidden">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-2 py-2.5 text-sm text-slate-300 hover:bg-white/5 hover:text-white"
            >
              {link.label}
            </Link>
          ))}
          <div className="mt-2 flex flex-col gap-2 border-t border-white/10 pt-3">
            {user ? (
              <Link
                href={user.role === 'admin' || user.role === 'staff' ? '/admin' : '/dashboard'}
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-300 hover:bg-white/5 hover:text-white"
              >
                <Avatar name={user.email} size={24} />
                {user.email}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-2 py-2.5 text-center text-sm text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-3.5 py-2.5 text-center text-sm font-medium text-white shadow-md shadow-cyan-500/20"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
