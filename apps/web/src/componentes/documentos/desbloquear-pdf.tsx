'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { desbloquearPdf } from '../../cliente/pdf/desbloquear';
import type { ResultadoDoDesbloqueio } from '../../cliente/pdf/desbloquear';
import { Botao } from '../botao';
import { CAMPO, ROTULO } from '../estilos';

interface Props {
  bytes: Uint8Array;
  aoDesbloquear: (bytesSemSenha: Uint8Array) => void;
  desbloquear?: (bytes: Uint8Array, senha: string) => Promise<ResultadoDoDesbloqueio>;
}

/** A senha vive só neste estado local, é apagada ao tentar e nunca sai do navegador: só o PDF desbloqueado segue adiante. */
export function DesbloquearPdf({ bytes, aoDesbloquear, desbloquear = (b, s) => desbloquearPdf(b, s) }: Props) {
  const [senha, setSenha] = useState('');
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function tentar(e: FormEvent) {
    e.preventDefault();
    if (ocupado || senha === '') return;
    const digitada = senha;
    setSenha('');
    setOcupado(true);
    setMensagem(null);
    const r = await desbloquear(bytes, digitada);
    setOcupado(false);
    if (r.tipo === 'ok') aoDesbloquear(r.bytes);
    else if (r.tipo === 'senha_errada' || r.tipo === 'senha_necessaria') setMensagem('A senha não confere. Tente de novo.');
    else setMensagem('Não consegui abrir esse PDF.');
  }

  return (
    <form onSubmit={(e) => void tentar(e)} className="flex flex-col gap-3 rounded-2xl bg-white p-4" aria-label="Desbloquear PDF">
      <p>Este PDF tem senha. Digite a senha para eu ler a fatura. Ela fica só no seu aparelho e não é enviada.</p>
      <label htmlFor="senha-do-pdf" className={ROTULO}>Senha do PDF</label>
      <input id="senha-do-pdf" type="password" autoComplete="off" value={senha} onChange={(e) => setSenha(e.target.value)} className={CAMPO} />
      <Botao type="submit" disabled={ocupado || senha === ''}>Desbloquear</Botao>
      {mensagem !== null && <p role="alert">{mensagem}</p>}
    </form>
  );
}
