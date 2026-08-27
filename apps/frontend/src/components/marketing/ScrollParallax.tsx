'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface ScrollParallaxProps {
  children: ReactNode;
  /** Pixels of vertical drift across one viewport height of scroll. Positive = moves down slower (lags). */
  strength?: number;
  className?: string;
}

/**
 * Ties an element's vertical position to scroll progress through its own
 * section — the background drifts at a different rate than the foreground,
 * giving the hero actual depth instead of a static gradient blob. A single
 * rAF-throttled scroll listener, no library.
 */
export function ScrollParallax({ children, strength = 60, className = '' }: ScrollParallaxProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let ticking = false;
    function update() {
      ticking = false;
      if (!node) return;
      const rect = node.parentElement?.getBoundingClientRect();
      if (!rect) return;
      const progress = 1 - (rect.top + rect.height / 2) / (window.innerHeight + rect.height);
      const offset = (progress - 0.5) * strength;
      node.style.transform = `translate3d(0, ${offset}px, 0)`;
    }

    function onScroll() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [strength]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
