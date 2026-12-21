'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

export const TAMANHO_MAXIMO = 2000;

interface Props {
  aoEnviar: (texto: string) => void;
  desabilitado?: boolean;
  /** Mostra o clipe "Enviar foto ou PDF". */
  aoAnexar?: () => void;
  anexoAberto?: boolean;
}

/** Barra de mensagem do design: clipe, campo arredondado e botão amarelo com a seta. */
export function CampoMensagem({ aoEnviar, desabilitado = false, aoAnexar, anexoAberto = false }: Props) {
  const [texto, setTexto] = useState('');

  function enviar(e: FormEvent) {
    e.preventDefault();
    const limpo = texto.trim();
    if (limpo === '' || desabilitado) return;
    aoEnviar(limpo);
    setTexto('');
  }

  return (
    <form onSubmit={enviar} className="m-0 flex items-center gap-2 border-t border-linha bg-nevoa px-3 py-2.5">
      {aoAnexar && (
        <button
          type="button" aria-label="Enviar foto ou PDF" aria-expanded={anexoAberto} onClick={aoAnexar}
          className={`flex size-11 flex-none items-center justify-center rounded-full border-0 text-ameixa ${anexoAberto ? 'bg-ceu' : 'bg-transparent'}`}
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.4 3.4 0 0 1 5 5l-8.5 8.5a1.7 1.7 0 0 1-2.5-2.5L14.5 7.5" />
          </svg>
        </button>
      )}
      <label htmlFor="mensagem" className="sr-only">Mensagem</label>
      <input
        id="mensagem" value={texto} maxLength={TAMANHO_MAXIMO} autoComplete="off" placeholder="Ex.: mercado 84,90"
        onChange={(e) => setTexto(e.target.value)}
        className="h-[46px] min-w-0 flex-1 rounded-full border border-borda-campo bg-white px-[18px] text-base text-ameixa placeholder:text-texto-2"
      />
      <button
        type="submit" aria-label="Enviar" disabled={desabilitado || texto.trim() === ''}
        className="flex size-[46px] flex-none items-center justify-center rounded-full border-0 bg-destaque text-ameixa disabled:opacity-50"
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20V5M5 12l7-7 7 7" />
        </svg>
      </button>
    </form>
  );
}
