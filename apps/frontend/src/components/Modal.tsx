'use client';

import { useEffect, useId, useRef } from 'react';
import { XIcon } from '@/components/icons';

interface ModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Tailwind max-width class for the card — defaults to the original size; wider modals (e.g. Add Funds) can opt into 'max-w-xl'. */
  maxWidthClassName?: string;
  /** Tailwind max-height class for the card — defaults to the original 90vh; content-heavy modals (e.g. Rent Number's multi-select) can opt into more room. */
  maxHeightClassName?: string;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  maxWidthClassName = 'max-w-lg',
  maxHeightClassName = 'max-h-[90vh]',
}: ModalProps) {
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);

  // Every caller mounts/unmounts this component per open/close (no `open`
  // prop), so mount-time setup + unmount-time teardown is exactly the
  // dialog's lifecycle — no extra state needed to track visibility.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const firstFocusable = cardRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (firstFocusable ?? cardRef.current)?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !cardRef.current) return;

      const focusable = Array.from(cardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      // dark:bg-black/70, not just a darker version of the light backdrop —
      // in dark mode the page behind is already near-black, so a
      // slate-900/40 tint barely dims it at all and the modal (also
      // slate-900) never visually separates from its own backdrop. A truly
      // black, more opaque scrim gives the card something to pop forward
      // against, the same way the light backdrop does over a white page.
      className="fixed inset-0 z-30 flex cursor-pointer items-center justify-center bg-slate-900/40 p-4 dark:bg-black/70"
      onClick={onClose}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        // dark:border — shadow-xl alone (a black shadow) does nothing
        // against an already-dark backdrop, so the card's edge needs an
        // actual border to read as a distinct surface instead of blurring
        // into the scrim behind it. cursor-default overrides the backdrop's
        // cursor-pointer, which would otherwise inherit onto every bit of
        // non-interactive text inside the card.
        className={`flex w-full ${maxWidthClassName} ${maxHeightClassName} flex-col overflow-hidden rounded-2xl bg-white p-5 shadow-xl outline-none dark:border dark:border-slate-700 dark:bg-slate-900 cursor-default`}
      >
        <div className="mb-4 flex shrink-0 items-start justify-between">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
          >
            <XIcon width={18} height={18} />
          </button>
        </div>
        {/* A flex container itself (not just overflow-y-auto) so a child
            using flex-1 (rather than h-full, which needs a % height chain
            that flex-basis: 0% siblings don't reliably provide) can claim
            the remaining space below the pinned header — see
            RentNumberButton's modal for the caller that relies on this. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
