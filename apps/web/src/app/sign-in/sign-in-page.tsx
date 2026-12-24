'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createAuthenticatorSupabase } from '@/client/supabase-authenticator';
import { SignInForm } from '@/components/sign-in/sign-in-form';
import type { SignInMode } from '@/components/sign-in/sign-in-form';
import { ScreenSignIn } from '@/components/sign-in/screen-sign-in';

export function SignInPage({ initialMode }: { initialMode: SignInMode }) {
  const router = useRouter();
  const authenticator = useMemo(() => createAuthenticatorSupabase(), []);
  return (
    <ScreenSignIn>
      <SignInForm initialMode={initialMode} authenticator={authenticator} onSuccess={() => router.replace('/map')} />
    </ScreenSignIn>
  );
}
