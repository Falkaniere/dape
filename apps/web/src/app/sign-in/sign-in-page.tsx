'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createAuthenticatorSupabase } from '@/client/supabase-authenticator';
import { SignInForm } from '@/components/sign-in/sign-in-form';
import type { SignInMode } from '@/components/sign-in/sign-in-form';
import { ScreenSignIn } from '@/components/sign-in/screen-sign-in';

export function SignInPage({ initialMode, inviteOnly }: { initialMode: SignInMode; inviteOnly: boolean }) {
  const router = useRouter();
  const authenticator = useMemo(() => createAuthenticatorSupabase(), []);
  return (
    <ScreenSignIn>
      <SignInForm initialMode={initialMode} inviteOnly={inviteOnly} authenticator={authenticator} onSuccess={() => router.replace('/now')} />
    </ScreenSignIn>
  );
}
