import { loadInviteOnly } from '@/server/session/load-signup';
import { SignInPage } from './sign-in-page';

/** `?mode=returning` comes from "Já tenho conta" on the onboarding screen. */
export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  const { mode } = await searchParams;
  return <SignInPage initialMode={mode === 'returning' ? 'returning' : 'new'} inviteOnly={await loadInviteOnly()} />;
}
