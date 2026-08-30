import { Suspense } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { LoginForm } from '@/components/LoginForm';
import { checkCoreApi, getServiceCountLabel } from '@/lib/authStatus';

export default async function LoginPage() {
  const [statusOk, serviceCountLabel] = await Promise.all([checkCoreApi(), getServiceCountLabel()]);

  return (
    <AuthShell
      mode="login"
      title="Welcome Back"
      subtitle="Sign in to access your virtual numbers and wallet."
      statusOk={statusOk}
      serviceCountLabel={serviceCountLabel}
    >
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
