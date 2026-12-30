'use client';

import { useImperativeHandle, useRef, useState } from 'react';
import type { FormEvent, Ref } from 'react';

export const MAX_SIZE = 2000;

export interface MessageFieldHandle {
  /** Puts the beginning of a message in the field and the cursor after it. */
  start: (text: string) => void;
}

interface Props {
  ref?: Ref<MessageFieldHandle>;
  onSend: (text: string) => void;
  disabled?: boolean;
  /** Why no message can be written now. Blocks the whole bar and keeps what was typed. */
  waiting?: string | null;
  /** Mostra o clipe "Enviar foto, PDF ou planilha". */
  onAnexar?: () => void;
  attachmentAberto?: boolean;
  /** Already written when the Conversa opens. */
  initialText?: string;
}

/** The design's message bar: paperclip, rounded field and yellow button with the arrow. */
export function MessageField({ ref, onSend, disabled = false, waiting = null, onAnexar, attachmentAberto = false, initialText = '' }: Props) {
  const [text, setText] = useState(initialText);
  const blocked = disabled || waiting !== null;
  const field = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    start: (beginning) => {
      setText(beginning);
      field.current?.focus();
    },
  }), []);

  function send(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (clean === '' || blocked) return;
    onSend(clean);
    setText('');
  }

  return (
    <form onSubmit={send} className="m-0 flex items-center gap-2 border-t border-line bg-white px-3 py-2.5">
      {onAnexar && (
        <button
          type="button" aria-label="Enviar foto, PDF ou planilha" aria-expanded={attachmentAberto} onClick={onAnexar} disabled={waiting !== null}
          className={`flex size-11 flex-none items-center justify-center rounded-full border-0 text-plum disabled:opacity-50 ${attachmentAberto ? 'bg-sky' : 'bg-transparent'}`}
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.4 3.4 0 0 1 5 5l-8.5 8.5a1.7 1.7 0 0 1-2.5-2.5L14.5 7.5" />
          </svg>
        </button>
      )}
      <label htmlFor="message" className="sr-only">Mensagem</label>
      <input
        ref={field} id="message" value={text} maxLength={MAX_SIZE} autoComplete="off" disabled={waiting !== null} placeholder={waiting ?? 'Um gasto ou uma pergunta'}
        onChange={(e) => setText(e.target.value)}
        className="h-[46px] min-w-0 flex-1 rounded-full border border-field-border bg-mist px-[18px] text-base text-plum placeholder:text-muted disabled:opacity-60"
      />
      <button
        type="submit" aria-label="Enviar" disabled={blocked || text.trim() === ''}
        className="flex size-[46px] flex-none items-center justify-center rounded-full border-0 bg-accent text-plum disabled:opacity-50"
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20V5M5 12l7-7 7 7" />
        </svg>
      </button>
    </form>
  );
}
