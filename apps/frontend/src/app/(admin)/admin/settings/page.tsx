export default function AdminSettingsPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold">Settings</h1>
      <p className="mt-2 text-white/70 text-sm">
        Admin team management (invite admins, assign the &apos;admin&apos; role used by
        middleware.ts), general site settings. Dynamic pricing engine config is Phase 2. See
        docs/DASHBOARD_PLAN.md §B9.
      </p>
    </div>
  );
}
