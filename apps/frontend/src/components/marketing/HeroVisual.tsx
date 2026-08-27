'use client';

import { useEffect, useRef, useState } from 'react';

const DEMO_SERVICE = 'Telegram';
const DEMO_PHONE = '1 202 555 0148';
const DEMO_CODE = '482 913';

type Phase = 'waiting' | 'received';

const PHASE_MS: Record<Phase, number> = { waiting: 2600, received: 3200 };
const MAX_TILT_DEG = 4;

export function HeroVisual() {
  const [phase, setPhase] = useState<Phase>('waiting');
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timeout = setTimeout(() => setPhase((p) => (p === 'waiting' ? 'received' : 'waiting')), PHASE_MS[phase]);
    return () => clearTimeout(timeout);
  }, [phase]);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!wrapperRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left - rect.width / 2) / (rect.width / 2);
    const relY = (e.clientY - rect.top - rect.height / 2) / (rect.height / 2);
    setTilt({ x: relY * -MAX_TILT_DEG, y: relX * MAX_TILT_DEG });
  }

  function handleMouseLeave() {
    setTilt({ x: 0, y: 0 });
  }

  const received = phase === 'received';

  return (
    <div
      ref={wrapperRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative mx-auto w-full max-w-sm [perspective:1200px]"
      aria-hidden="true"
    >
      {/* ambient glow behind the whole composition */}
      <div className="absolute inset-0 -z-10 rounded-[2rem] bg-gradient-to-br from-cyan-500/30 via-violet-500/25 to-cyan-400/20 blur-2xl" />

      {/* depth layer: a second card offset behind the primary one */}
      <div
        aria-hidden="true"
        className="absolute inset-x-6 -top-3 -z-[5] h-full rounded-3xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-sm"
        style={{ transform: 'rotate(-4deg) translateZ(-40px)' }}
      />

      <div
        style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`, transformStyle: 'preserve-3d' }}
        className="relative rounded-3xl border border-white/10 bg-slate-900/70 p-5 shadow-2xl shadow-cyan-950/30 backdrop-blur-xl transition-transform duration-150 ease-out"
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <span className="h-2 w-2 rounded-full bg-cyan-400" /> Live rental
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-500 ${
              received ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
            }`}
          >
            {received ? 'Received' : 'Waiting'}
          </span>
        </div>

        <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-slate-500">Service</p>
          <p className="text-sm font-semibold text-slate-100">{DEMO_SERVICE}</p>
          <p className="mt-3 text-xs text-slate-500">Number</p>
          <p className="font-mono text-sm text-slate-100">+{DEMO_PHONE}</p>
        </div>

        <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-slate-500">Verification code</p>
          <div className="mt-1 flex h-8 items-center">
            {received ? (
              <p className="animate-[fadeIn_0.4s_ease-out] font-mono text-xl font-bold tracking-widest text-emerald-400">
                {DEMO_CODE}
              </p>
            ) : (
              <div className="flex gap-1.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-600"
                    style={{ animationDelay: `${i * 150}ms` }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          {received ? 'Balance charged only now — code delivered.' : 'No charge yet — waiting for the SMS.'}
        </p>
      </div>

      {/* floating trust chip, on its own foreground plane */}
      <div
        className="animate-idle-float absolute -bottom-4 -left-6 hidden rounded-xl border border-white/10 bg-slate-900/90 px-3 py-2 text-xs font-medium text-slate-300 shadow-lg backdrop-blur-md sm:block"
        style={{ transform: 'translateZ(60px)' }}
      >
        No code, no charge
      </div>
    </div>
  );
}
