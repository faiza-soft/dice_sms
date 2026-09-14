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
  { href: '/contact', label: 'Contact' },
];

// Pages redesigned with the light theme — everything else keeps the
// original dark chrome unchanged. Extend this as more pages get the
// light-theme treatment.
const LIGHT_PAGES = ['/', '/pricing', '/api', '/blog'];

// Matches the reference image's exact nav set/order — used only on '/'.
const HOME_NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/api', label: 'API' },
  { href: '/blog', label: 'Blogs' },
  { href: '/contact', label: 'Contact' },
];

interface CurrentUser {
  email: string;
  role: 'user' | 'staff' | 'admin';
}

export function SiteHeader() {
  const pathname = usePathname();
  // LIGHT_PAGES get a light-mode header to match their own light-themed
  // sections — every other route keeps the site's normal dark chrome unchanged.
  // Blog post detail pages (/blog/[slug]) are also light-themed, so match
  // that whole subtree, not just the exact listing path.
  const isLightPage = LIGHT_PAGES.includes(pathname) || pathname.startsWith('/blog/');
  const navLinks = isLightPage ? HOME_NAV_LINKS : NAV_LINKS;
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
      className={`sticky top-0 z-40 border-b px-4 transition-all duration-300 sm:px-6 ${
        isLightPage ? 'border-slate-200 bg-white' : 'border-white/10 bg-slate-950'
      } ${scrolled ? 'py-3 shadow-lg shadow-black/20' : 'py-4'}`}
    >
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-4">
        <Link
          href="/"
          className={`flex items-center gap-2.5 font-semibold tracking-tight ${isLightPage ? 'text-slate-900' : 'text-white'}`}
        >
          <Logo size={44} />
          <span className="text-lg">DiceSMS</span>
        </Link>
        <nav className={`hidden items-center gap-5 text-sm md:flex ${isLightPage ? 'text-slate-500' : 'text-slate-400'}`}>
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? 'page' : undefined}
              className={
                pathname === link.href
                  ? 'font-medium text-indigo-600'
                  : isLightPage
                    ? 'hover:text-slate-900'
                    : 'hover:text-white'
              }
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className={`flex items-center justify-end gap-5 text-sm ${isLightPage ? 'text-slate-500' : 'text-slate-400'}`}>
          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <Link
                href={user.role === 'admin' || user.role === 'staff' ? '/admin' : '/dashboard'}
                title={user.email}
                className={`flex items-center gap-2 rounded-lg p-1 ${isLightPage ? 'hover:bg-slate-100' : 'hover:bg-white/5'}`}
              >
                <Avatar name={user.email} size={32} />
              </Link>
            ) : isLightPage ? (
              <>
                <Link
                  href="/login"
                  className="rounded-lg border border-slate-300 px-3.5 py-2 font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 font-medium text-white shadow-md shadow-indigo-600/20 transition-colors hover:bg-indigo-500"
                >
                  Sign up
                </Link>
              </>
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
            className={`rounded-lg p-1.5 md:hidden ${isLightPage ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 hover:bg-white/5'}`}
          >
            {menuOpen ? <XIcon width={22} height={22} /> : <MenuIcon width={22} height={22} />}
          </button>
        </div>
      </div>

      {/* Mobile nav drawer — plain-flow dropdown under the header, md:hidden. */}
      {menuOpen && (
        <div
          className={`mx-auto mt-4 flex max-w-6xl flex-col gap-1 border-t pt-4 pb-2 md:hidden ${isLightPage ? 'border-slate-200' : 'border-white/10'}`}
        >
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? 'page' : undefined}
              className={`rounded-lg px-2 py-2.5 text-sm ${
                pathname === link.href
                  ? 'font-medium text-indigo-600'
                  : isLightPage
                    ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {link.label}
            </Link>
          ))}
          <div className={`mt-2 flex flex-col gap-2 border-t pt-3 ${isLightPage ? 'border-slate-200' : 'border-white/10'}`}>
            {user ? (
              <Link
                href={user.role === 'admin' || user.role === 'staff' ? '/admin' : '/dashboard'}
                className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm ${isLightPage ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}
              >
                <Avatar name={user.email} size={24} />
                {user.email}
              </Link>
            ) : isLightPage ? (
              <>
                <Link
                  href="/login"
                  className="rounded-lg border border-slate-300 px-2 py-2.5 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg bg-indigo-600 px-3.5 py-2.5 text-center text-sm font-medium text-white shadow-md shadow-indigo-600/20"
                >
                  Sign up
                </Link>
              </>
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
