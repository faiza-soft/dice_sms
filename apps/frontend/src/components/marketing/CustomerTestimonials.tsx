'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, StarIcon } from '../icons';

export interface Testimonial {
  id: string;
  name: string;
  rating: number;
  quote: string;
}

const AVATAR_COLORS = [
  'bg-orange-50 text-orange-500 dark:bg-orange-500/10 dark:text-orange-400',
  'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
  'bg-pink-50 text-pink-500 dark:bg-pink-500/10 dark:text-pink-400',
  'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400',
  'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400',
];

/**
 * Real customer testimonials pulled from the database (see
 * /testimonials and the admin-testimonials CRUD) — only ever renders
 * rows an admin actually entered after a real customer left them.
 * Same card-row shape as the reference's "What Our Customers Say"
 * carousel: avatar badge, bold name-line, star rating, quote body,
 * edge scroll arrows.
 */
export function CustomerTestimonials({ testimonials }: { testimonials: Testimonial[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollEdges = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateScrollEdges();
    window.addEventListener('resize', updateScrollEdges);
    return () => window.removeEventListener('resize', updateScrollEdges);
  }, []);

  const scrollByAmount = (dir: 1 | -1) => {
    scrollerRef.current?.scrollBy({ left: dir * 300, behavior: 'smooth' });
  };

  return (
    <div className="relative mt-10">
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByAmount(-1)}
          aria-label="Scroll left"
          className="absolute left-0 top-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <ChevronLeftIcon width={14} height={14} />
        </button>
      )}
      <div
        ref={scrollerRef}
        onScroll={updateScrollEdges}
        className="flex flex-nowrap gap-5 overflow-x-auto scroll-smooth px-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {testimonials.map((t, i) => (
          <div key={t.id} className="w-72 shrink-0 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}
              >
                {t.name.trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t.name}</h3>
                <div className="flex items-center gap-0.5" aria-label={`${t.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }).map((_, star) => (
                    <StarIcon
                      key={star}
                      width={12}
                      height={12}
                      className={star < t.rating ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200 dark:fill-slate-700 dark:text-slate-700'}
                    />
                  ))}
                </div>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t.quote}</p>
          </div>
        ))}
      </div>
      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByAmount(1)}
          aria-label="Scroll right"
          className="absolute right-0 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <ChevronRightIcon width={14} height={14} />
        </button>
      )}
    </div>
  );
}
