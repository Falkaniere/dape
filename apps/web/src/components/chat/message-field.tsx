'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

export const MAX_SIZE = 2000;

const SHORTCUTS = [
  { label: 'Gastei', start: 'gastei ' },
  { label: 'Recebi', start: 'recebi ' },
  { label: 'E se eu comprar…', start: 'e se eu comprar ' },
] as const;

/** Swaps the beginning of the sentence, keeping what was typed after another shortcut. */
function startWith(start: string, text: string): string {
  const current = SHORTCUTS.find((s) => text.toLowerCase().startsWith(s.start));
  return start + (current === undefined ? text : text.slice(current.start.length));
}

interface Props {
  onSend: (text: string) => void;
  disabled?: boolean;
  /** Why no message can be written now. Blocks the whole bar and keeps what was typed. */
  waiting?: string | null;
  /** Mostra o clipe "Enviar foto ou PDF". */
  onAnexar?: () => void;
  attachmentAberto?: boolean;
}

/** The design's message bar: shortcuts, paperclip, rounded field and yellow button with the arrow. */
export function MessageField({ onSend, disabled = false, waiting = null, onAnexar, attachmentAberto = false }: Props) {
  const [text, setText] = useState('');
  const blocked = disabled || waiting !== null;
  const field = useRef<HTMLInputElement>(null);

  function applyShortcut(start: string) {
    setText((t) => startWith(start, t).slice(0, MAX_SIZE));
    field.current?.focus();
  }

  function send(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (clean === '' || blocked) return;
    onSend(clean);
    setText('');
  }

  return (
    <>
      <div role="group" aria-label="Atalhos" className="flex gap-2 overflow-x-auto bg-sky px-3 py-2">
        {SHORTCUTS.map((s) => (
          <button
            key={s.label} type="button" onClick={() => applyShortcut(s.start)} disabled={waiting !== null}
            className="min-h-11 flex-none rounded-full border border-field-border bg-white px-4 text-[15px] text-plum disabled:opacity-50"
          >
            {s.label}
          </button>
        ))}
      </div>
      <form onSubmit={send} className="m-0 flex items-center gap-2 border-t border-line bg-mist px-3 py-2.5">
        {onAnexar && (
          <button
            type="button" aria-label="Enviar foto ou PDF" aria-expanded={attachmentAberto} onClick={onAnexar} disabled={waiting !== null}
            className={`flex size-11 flex-none items-center justify-center rounded-full border-0 text-plum disabled:opacity-50 ${attachmentAberto ? 'bg-sky' : 'bg-transparent'}`}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.4 3.4 0 0 1 5 5l-8.5 8.5a1.7 1.7 0 0 1-2.5-2.5L14.5 7.5" />
            </svg>
          </button>
        )}
        <label htmlFor="message" className="sr-only">Mensagem</label>
        <input
          ref={field} id="message" value={text} maxLength={MAX_SIZE} autoComplete="off" disabled={waiting !== null} placeholder={waiting ?? 'Ex.: mercado 84,90'}
          onChange={(e) => setText(e.target.value)}
          className="h-[46px] min-w-0 flex-1 rounded-full border border-field-border bg-white px-[18px] text-base text-plum placeholder:text-muted disabled:opacity-60"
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
    </>
  );
}
