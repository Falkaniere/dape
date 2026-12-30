'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { BUTTON_TEXT } from './styles';

interface Props {
  label: string;
  children: ReactNode;
  onDismiss: () => void;
  /** The content has its own button to close. */
  closeInContent?: boolean;
}

/** Bottom sheet over a native `<dialog>`, which already traps focus and closes with Esc or the Back gesture. */
export function Sheet({ label, children, onDismiss, closeInContent = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    ref.current?.showModal();
    // Saving unmounts the dialog without closing it, and the browser only gives the focus back on close.
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref} aria-label={label} onClose={onDismiss}
      className="mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl border-0 bg-white p-0 text-plum backdrop:bg-plum/60"
    >
      <div className="flex flex-col px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {!closeInContent && <button type="button" className={`${BUTTON_TEXT} self-end`} onClick={() => ref.current?.close()}>Fechar</button>}
        {children}
      </div>
    </dialog>
  );
}
