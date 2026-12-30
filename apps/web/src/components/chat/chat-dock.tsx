'use client';

import { usePathname } from 'next/navigation';
import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { ConversationPanel } from './conversation-panel';

const Dock = createContext<{ open: boolean; toggle: () => void } | null>(null);

/** These screens already are the Conversa. */
const IS_CONVERSATION = /^\/(chat|documents)(\/|$)/;

/** Whether the Conversa is beside the screen on a computer: open on Agora until the user says otherwise, and the choice follows them. */
export function ChatDockProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? path === '/now';
  return <Dock value={{ open, toggle: () => setChosen(!open) }}>{children}</Dock>;
}

function useDock() {
  const dock = useContext(Dock);
  const path = usePathname();
  return IS_CONVERSATION.test(path) ? null : dock;
}

export function ChatDockToggle({ className = '' }: { className?: string }) {
  const dock = useDock();
  if (dock === null) return null;
  return (
    <button type="button" aria-expanded={dock.open} onClick={dock.toggle} className={`hidden min-h-11 items-center rounded-xl border border-plum bg-white px-4 text-base text-plum lg:flex ${className}`}>
      {dock.open ? 'Fechar conversa' : 'Abrir conversa'}
    </button>
  );
}

export function ConversationDock({ children }: { children: ReactNode }) {
  const dock = useDock();
  return dock === null ? null : <ConversationPanel open={dock.open}>{children}</ConversationPanel>;
}
