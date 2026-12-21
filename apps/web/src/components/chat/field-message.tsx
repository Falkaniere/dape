'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

export const SIZE_MAX = 2000;

interface Props {
  toSend: (text: string) => void;
  disabled?: boolean;
  /** Shows the "Enviar foto ou PDF" paperclip. */
  toAttach?: () => void;
  attachmentOpen?: boolean;
}

/** The design's message bar: paperclip, rounded field and yellow button with the arrow. */
export function FieldMessage({ toSend, disabled = false, toAttach, attachmentOpen = false }: Props) {
  const [text, setText] = useState('');

  function send(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (clean === '' || disabled) return;
    toSend(clean);
    setText('');
  }

  return (
    <form onSubmit={send} className="m-0 flex items-center gap-2 border-t border-line bg-mist px-3 py-2.5">
      {toAttach && (
        <button
          type="button" aria-label="Enviar foto ou PDF" aria-expanded={attachmentOpen} onClick={toAttach}
          className={`flex size-11 flex-none items-center justify-center rounded-full border-0 text-plum ${attachmentOpen ? 'bg-sky' : 'bg-transparent'}`}
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.4 3.4 0 0 1 5 5l-8.5 8.5a1.7 1.7 0 0 1-2.5-2.5L14.5 7.5" />
          </svg>
        </button>
      )}
      <label htmlFor="message" className="sr-only">Mensagem</label>
      <input
        id="message" value={text} maxLength={SIZE_MAX} autoComplete="off" placeholder="Ex.: mercado 84,90"
        onChange={(e) => setText(e.target.value)}
        className="h-[46px] min-w-0 flex-1 rounded-full border border-border-field bg-white px-[18px] text-base text-plum placeholder:text-text-2"
      />
      <button
        type="submit" aria-label="Enviar" disabled={disabled || text.trim() === ''}
        className="flex size-[46px] flex-none items-center justify-center rounded-full border-0 bg-highlight text-plum disabled:opacity-50"
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20V5M5 12l7-7 7 7" />
        </svg>
      </button>
    </form>
  );
}
