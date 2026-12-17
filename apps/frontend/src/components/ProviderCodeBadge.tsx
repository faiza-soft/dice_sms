/** A provider's short code ("G"). The server only sends one to users allowed to see it, so this renders nothing for everyone else. */
export function ProviderCodeBadge({ code }: { code?: string | null }) {
  if (!code) return null;
  return (
    <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold leading-none text-slate-700 dark:bg-slate-700 dark:text-slate-200">
      {code}
    </span>
  );
}
