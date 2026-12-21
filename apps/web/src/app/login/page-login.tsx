'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createAuthenticatorSupabase } from '@/client/authenticator-supabase';
import { FormLogin } from '@/components/login/form-login';
import { ScreenLogin } from '@/components/login/screen-login';

export function PageLogin() {
  const router = useRouter();
  const authenticator = useMemo(() => createAuthenticatorSupabase(), []);
  return (
    <ScreenLogin>
      <FormLogin authenticator={authenticator} onSuccess={() => router.replace('/map')} />
    </ScreenLogin>
  );
}
