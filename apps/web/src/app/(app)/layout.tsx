import type { ReactNode } from 'react';
import { AppHeader } from '@/components/app-header';
import { BottomNavigation } from '@/components/bottom-navigation';
import { PlanNotice } from '@/components/billing/plan-notice';
import { loadPlanView } from '@/server/session/plan-status';
import { InstallModal } from '@/components/install/install-modal';

/**
 * Each screen paints its own background (sky, mist or plum) and, on mobile, reserves the 72px of the fixed tab bar
 * (`pb-[72px] lg:pb-0` on `main`), so the space takes on the screen's color.
 */
export default async function LayoutApp({ children }: { children: ReactNode }) {
  const plan = await loadPlanView();
  return (
    <div className="relative flex min-h-dvh flex-col">
      <AppHeader />
      <PlanNotice notice={plan?.notice ?? null} />
      {children}
      <BottomNavigation />
      <InstallModal />
    </div>
  );
}
