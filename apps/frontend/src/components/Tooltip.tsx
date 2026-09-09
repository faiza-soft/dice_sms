'use client';

import * as TooltipPrimitive from '@radix-ui/react-tooltip';

/**
 * Wrap once around whatever region uses <Tooltip> below — Radix shares one
 * hover-delay timer across every tooltip inside a single Provider, so
 * moving between two tooltipped controls doesn't re-wait the full delay.
 * Kept local to whichever page needs it (not app-wide) since most pages
 * don't use tooltips at all yet.
 */
export function TooltipProvider({ children }: { children: React.ReactNode }) {
  return (
    <TooltipPrimitive.Provider delayDuration={200}>
      {children}
    </TooltipPrimitive.Provider>
  );
}

interface TooltipProps {
  /** What the tooltip says. Omit (or pass a falsy value) to render `children` completely inert — no wrapper, no hover behavior — so a caller can conditionally show a hint without an extra branch. */
  content?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * A small dark popover on hover/focus — replaces the native `title`
 * attribute, which two things defeat: it never shows on a disabled form
 * element (Chromium doesn't dispatch pointer events to one at all — see
 * AdminProvidersClient.tsx's Add Provider button, the reason this
 * component exists), and it looks like a stock OS tooltip rather than
 * matching the app.
 *
 * Because a disabled `<button>` still won't receive Radix's own
 * hover/focus tracking either (same root cause), the trigger you pass in
 * should be a wrapping element around the real control when that control
 * might be disabled — e.g. `<Tooltip content="..."><span tabIndex={0}>
 * <button disabled>...</button></span></Tooltip>` — the span, not the
 * button, is what actually receives the hover/focus that opens this.
 */
export function Tooltip({ content, children }: TooltipProps) {
  if (!content) return <>{children}</>;

  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side="top"
          align="center"
          sideOffset={8}
          className="z-50 max-w-xs rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
        >
          {content}
          <TooltipPrimitive.Arrow className="fill-slate-900" width={10} height={5} />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
