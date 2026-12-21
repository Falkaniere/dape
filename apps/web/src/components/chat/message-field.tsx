'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../button';

export const MAX_SIZE = 2000;

export function MessageField({ onSend, disabled = false }: { onSend: (text: string) => void; disabled?: boolean }) {
  const [text, setText] = useState('');

  function send(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (clean === '' || disabled) return;
    onSend(clean);
    setText('');
  }

  return (
    <form onSubmit={send} className="flex gap-2">
      <label htmlFor="message" className="sr-only">Mensagem</label>
      <input
        id="message" value={text} maxLength={MAX_SIZE} autoComplete="off" placeholder="Ex.: mercado 84,90"
        onChange={(e) => setText(e.target.value)} className="min-h-11 flex-1 rounded-full border px-4"
      />
      <Button type="submit" disabled={disabled || text.trim() === ''}>Enviar</Button>
    </form>
  );
}
