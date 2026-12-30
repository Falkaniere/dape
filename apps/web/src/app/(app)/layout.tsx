import Link from 'next/link';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import type { ReactNode } from 'react';
import { AppHeader } from '@/components/app-header';
import { BottomNavigation } from '@/components/bottom-navigation';
import { ChatDockProvider, ConversationDock } from '@/components/chat/chat-dock';
import { InstallModal } from '@/components/install/install-modal';
import { isPhone } from '@/server/http/is-phone';
import { ConversationBeside } from './conversation-beside';

/**
 * Each screen paints its own background (sky, mist or plum) and, on mobile, reserves the 72px of the fixed tab bar
 * (`pb-[72px] lg:pb-0` on `main`), so the space takes on the screen's color. On a computer the Conversa opens beside.
 */
export default async function LayoutApp({ children }: { children: ReactNode }) {
  const phone = isPhone(await headers());
  return (
    <ChatDockProvider>
      <div className="relative flex min-h-dvh flex-col">
        <AppHeader />
        <div className="flex flex-1">
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
          <ConversationDock>
            {phone
              ? <Link href="/chat" className="flex min-h-11 items-center px-5 text-plum underline underline-offset-[3px]">Abrir a conversa</Link>
              : <Suspense fallback={<p role="status" className="m-0 px-5 text-base text-muted">Abrindo a conversa…</p>}><ConversationBeside /></Suspense>}
          </ConversationDock>
        </div>
        <BottomNavigation />
        <InstallModal />
      </div>
    </ChatDockProvider>
  );
}
