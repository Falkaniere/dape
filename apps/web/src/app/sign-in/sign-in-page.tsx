'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createAuthenticatorSupabase } from '@/client/supabase-authenticator';
import { SignInForm } from '@/components/sign-in/sign-in-form';

export function SignInPage() {
  const router = useRouter();
  const authenticator = useMemo(() => createAuthenticatorSupabase(), []);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <h1>Entrar</h1>
      <SignInForm authenticator={authenticator} onSuccess={() => router.replace('/map')} />
    </main>
  );
}
