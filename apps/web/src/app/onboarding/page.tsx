import { ComingSoon } from '@/components/onboarding/coming-soon';
import { Welcome } from '@/components/onboarding/welcome';
import { loadInviteOnly } from '@/server/session/load-signup';

export const dynamic = 'force-dynamic';

export default async function Page() {
  return (await loadInviteOnly()) ? <ComingSoon /> : <Welcome />;
}
