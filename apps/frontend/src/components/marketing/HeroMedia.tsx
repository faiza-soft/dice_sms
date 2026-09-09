'use client';

import { useEffect, useRef } from 'react';

/**
 * Decorative hero visual — stock footage (Pexels, free-to-use license, see
 * public/hero/), not a product demo. Stays on the poster frame instead of
 * autoplaying for prefers-reduced-motion, same convention ScrollParallax and
 * the old LiveInboxDemo used.
 */
export function HeroMedia() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    video.muted = true;
    video.play().catch(() => undefined);
  }, []);

  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60">
      <video
        ref={videoRef}
        className="aspect-[4/5] w-full object-cover"
        poster="/hero/hero-phone-poster.jpg"
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
      >
        <source src="/hero/hero-phone.mp4" type="video/mp4" />
      </video>
    </div>
  );
}
