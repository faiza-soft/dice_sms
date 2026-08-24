import { DashboardClient } from '@/components/DashboardClient';

export default function DashboardPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold mb-1">SMS Verifications</h1>
      <p className="text-white/60 text-sm mb-6">
        Rent a phone number for 7min. Credits are only used if you receive the SMS code.
      </p>
      <DashboardClient />
    </div>
  );
}
