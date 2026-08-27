export function SiteBanner({ message, isEnabled }: { message: string; isEnabled: boolean }) {
  if (!isEnabled || !message.trim()) return null;

  return (
    <div className="bg-amber-400 px-4 py-2.5 text-center text-sm font-medium text-amber-950">{message}</div>
  );
}
