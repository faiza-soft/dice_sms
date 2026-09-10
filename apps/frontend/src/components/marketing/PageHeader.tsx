import type { ReactNode } from 'react';
import { Reveal } from '../Reveal';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  children?: ReactNode;
  align?: 'left' | 'center';
  /**
   * Optional decorative hero backdrop — a path under /public/backgrounds/
   * (Pexels, free-to-use). Sits behind a dark gradient so text stays legible.
   */
  image?: string;
}

export function PageHeader({ eyebrow, title, subtitle, children, align = 'left', image }: PageHeaderProps) {
  const centered = align === 'center';

  return (
    <section className="relative isolate overflow-hidden px-6 pb-16 pt-20 sm:pt-24">
      {image && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-cover bg-center"
            style={{ backgroundImage: `url(${image})` }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-b from-slate-950/50 via-slate-950/70 to-slate-950"
          />
        </>
      )}
      <div
        aria-hidden="true"
        className="absolute -top-24 left-1/2 -z-10 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-cyan-500/20 via-violet-500/20 to-fuchsia-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="bg-dot-grid absolute inset-0 -z-10 text-white/[0.07] [mask-image:radial-gradient(ellipse_50%_40%_at_50%_0%,black,transparent)]"
      />
      <div className={`mx-auto max-w-3xl ${centered ? 'text-center' : 'text-center sm:text-left'}`}>
        <Reveal>
          {eyebrow && (
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
              {eyebrow}
            </span>
          )}
          <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
            {title}
          </h1>
          {subtitle && <p className={`mt-4 text-lg text-slate-400 ${centered ? 'mx-auto' : 'sm:mx-0'} max-w-xl`}>{subtitle}</p>}
          {children}
        </Reveal>
      </div>
    </section>
  );
}
