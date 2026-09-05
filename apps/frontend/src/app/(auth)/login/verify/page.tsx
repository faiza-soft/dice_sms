import { Suspense } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { TwoFactorVerifyForm } from '@/components/TwoFactorVerifyForm';
import { checkCoreApi, getServiceCountLabel } from '@/lib/authStatus';

export default async function LoginVerifyPage() {
  const [statusOk, serviceCountLabel] = await Promise.all([checkCoreApi(), getServiceCountLabel()]);

  return (
    <AuthShell
      mode="login"
      title="Two-Factor Verification"
      subtitle="Enter the code we emailed you to finish signing in."
      statusOk={statusOk}
      serviceCountLabel={serviceCountLabel}
    >
      <Suspense fallback={null}>
        <TwoFactorVerifyForm />
      </Suspense>
    </AuthShell>
  );
}
