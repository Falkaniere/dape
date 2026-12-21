import type { ReactNode } from 'react';
import { AppHeader } from '@/components/app-header';
import { BottomNavigation } from '@/components/bottom-navigation';
import { InstallModal } from '@/components/install/install-modal';

/**
 * Each screen paints its own background (sky, mist or plum) and, on mobile, reserves the 72px of the fixed tab bar
 * (`pb-[72px] lg:pb-0` on `main`), so the space takes on the screen's color.
 */
export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <AppHeader />
      {children}
      <BottomNavigation />
      <InstallModal />
    </div>
  );
}
