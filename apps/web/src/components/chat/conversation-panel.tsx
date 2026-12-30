import type { ReactNode } from 'react';
import { WideOnly } from '../wide-only';

/** On a computer, the Conversa has its own column beside Agora, with its own scroll (docs/redesign/screens/12-now-desktop.png). */
export function ConversationPanel({ children }: { children: ReactNode }) {
  return (
    <aside data-tour="chat" aria-label="Conversa" className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-[360px] flex-none flex-col overflow-y-auto border-l border-line bg-white lg:flex">
      <h2 className="m-0 px-5 pt-6 pb-2 font-heading text-xl font-bold">Conversa</h2>
      <WideOnly>{children}</WideOnly>
    </aside>
  );
}
