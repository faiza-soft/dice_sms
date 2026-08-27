export function CodeSnippet({ lines }: { lines: string[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-xl">
      <div className="flex items-center gap-1.5 border-b border-slate-800 px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-slate-300">
        <code>
          {lines.map((line, i) => (
            <div key={i} className={line.startsWith('#') ? 'text-slate-500' : ''}>
              {line || ' '}
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}
