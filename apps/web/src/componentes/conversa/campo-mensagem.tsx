'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Botao } from '../botao';

export const TAMANHO_MAXIMO = 2000;

export function CampoMensagem({ aoEnviar, desabilitado = false }: { aoEnviar: (texto: string) => void; desabilitado?: boolean }) {
  const [texto, setTexto] = useState('');

  function enviar(e: FormEvent) {
    e.preventDefault();
    const limpo = texto.trim();
    if (limpo === '' || desabilitado) return;
    aoEnviar(limpo);
    setTexto('');
  }

  return (
    <form onSubmit={enviar} className="flex gap-2">
      <label htmlFor="mensagem" className="sr-only">Mensagem</label>
      <input
        id="mensagem" value={texto} maxLength={TAMANHO_MAXIMO} autoComplete="off" placeholder="Ex.: mercado 84,90"
        onChange={(e) => setTexto(e.target.value)} className="min-h-11 flex-1 rounded-full border px-4"
      />
      <Botao type="submit" disabled={desabilitado || texto.trim() === ''}>Enviar</Botao>
    </form>
  );
}
