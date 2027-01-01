import { redirect } from 'next/navigation';

/** The bare address has no screen of its own: it opens Agora. Without a session, the proxy sends to /onboarding first. */
export default function RootPage(): void {
  redirect('/now');
}
