import { Suspense } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { SignupForm } from '@/components/SignupForm';
import { checkCoreApi, getServiceCountLabel } from '@/lib/authStatus';

export default async function SignupPage() {
  const [statusOk, serviceCountLabel] = await Promise.all([checkCoreApi(), getServiceCountLabel()]);

  return (
    <AuthShell
      mode="signup"
      title="Create an Account"
      subtitle="Sign up in under a minute — deposit only when you're ready to rent."
      statusOk={statusOk}
      serviceCountLabel={serviceCountLabel}
    >
      <Suspense fallback={null}>
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}
