'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

type Variant = 'fade-up' | 'scale' | 'blur';

interface RevealProps {
  children: ReactNode;
  delayMs?: number;
  className?: string;
  variant?: Variant;
}

const VARIANT_HIDDEN: Record<Variant, string> = {
  'fade-up': 'translate-y-6 opacity-0',
  scale: 'scale-95 opacity-0',
  blur: 'opacity-0 blur-sm',
};

const VARIANT_VISIBLE: Record<Variant, string> = {
  'fade-up': 'translate-y-0 opacity-100',
  scale: 'scale-100 opacity-100',
  blur: 'opacity-100 blur-0',
};

/**
 * Fades/slides/scales content into view the first time it crosses the
 * viewport. Plain IntersectionObserver + CSS transition — no animation
 * library needed. Different variants let sections read as visually distinct
 * moments instead of the same entrance repeating down the page.
 */
export function Reveal({ children, delayMs = 0, className = '', variant = 'fade-up' }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-700 ease-out ${visible ? VARIANT_VISIBLE[variant] : VARIANT_HIDDEN[variant]} ${className}`}
    >
      {children}
    </div>
  );
}
