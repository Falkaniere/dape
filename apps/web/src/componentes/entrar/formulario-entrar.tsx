'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Autenticador } from '@/cliente/autenticador';
import { validarCodigo, validarEmail } from './validacao';

interface Props {
  autenticador: Autenticador;
  onSucesso: () => void;
}

type Etapa = 'email' | 'codigo';

const ESTILO_TITULO = 'm-0 font-titulo text-[28px] font-extrabold leading-[1.1]';
const ESTILO_TEXTO = 'text-[15px] leading-[1.4] text-ameixa-suave';
const ESTILO_ROTULO = 'text-[15px] font-bold';
const ESTILO_CAMPO = 'h-[50px] w-full rounded-xl border-0 bg-white px-4 text-base text-ameixa';
const ESTILO_BOTAO_PRINCIPAL = 'mt-1.5 h-[52px] rounded-xl border-0 bg-destaque text-lg font-bold text-ameixa disabled:opacity-60';
const ESTILO_BOTAO_SECUNDARIO = 'h-12 rounded-xl border border-ameixa-suave bg-transparent text-base text-white';
const ESTILO_FOCO = '[&_:focus-visible]:outline-3 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-destaque';

/** Login sem senha: e-mail → código de 6 números. O formato é validado antes de qualquer chamada ao servidor. */
export function FormularioEntrar({ autenticador, onSucesso }: Props) {
  const [etapa, setEtapa] = useState<Etapa>('email');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviarEmail(e: FormEvent) {
    e.preventDefault();
    if (!validarEmail(email)) return setErro('Confira o e-mail: ele precisa ter o formato nome@exemplo.com.');
    setErro(null);
    setEnviando(true);
    const r = await autenticador.enviarCodigo(email.trim());
    setEnviando(false);
    if (!r.ok) return setErro(r.mensagem);
    setEtapa('codigo');
  }

  async function enviarCodigo(e: FormEvent) {
    e.preventDefault();
    const v = validarCodigo(codigo);
    if (!v.ok) return setErro(v.mensagem);
    setErro(null);
    setEnviando(true);
    const r = await autenticador.verificarCodigo(email.trim(), v.codigo);
    setEnviando(false);
    if (!r.ok) return setErro(r.mensagem);
    onSucesso();
  }

  function voltarParaEmail() {
    setEtapa('email');
    setCodigo('');
    setErro(null);
  }

  return (
    <form onSubmit={etapa === 'email' ? enviarEmail : enviarCodigo} noValidate className={`m-0 flex flex-col gap-3 ${ESTILO_FOCO}`}>
      {etapa === 'email' ? (
        <>
          <h1 className={ESTILO_TITULO}>Comece seu mapa</h1>
          <p className={ESTILO_TEXTO}>Sem senha: você recebe um código de 6 números no e-mail.</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className={ESTILO_ROTULO}>Seu e-mail</label>
            <input
              id="email" type="email" autoComplete="email" placeholder="voce@email.com" className={ESTILO_CAMPO}
              value={email} onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button type="submit" disabled={enviando} className={ESTILO_BOTAO_PRINCIPAL}>Enviar código</button>
        </>
      ) : (
        <>
          <h1 className={ESTILO_TITULO}>Confira seu e-mail</h1>
          <p className={ESTILO_TEXTO}>Enviamos um código para {email.trim()}.</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="codigo" className={ESTILO_ROTULO}>Código de 6 números</label>
            <input
              id="codigo" inputMode="numeric" autoComplete="one-time-code" className={`${ESTILO_CAMPO} tracking-[0.3em]`}
              value={codigo} onChange={(e) => setCodigo(e.target.value)}
            />
          </div>
          <button type="submit" disabled={enviando} className={ESTILO_BOTAO_PRINCIPAL}>Entrar</button>
          <button type="button" onClick={voltarParaEmail} className={ESTILO_BOTAO_SECUNDARIO}>Usar outro e-mail</button>
        </>
      )}
      {erro !== null && (
        <p role="alert" className="rounded-xl bg-ameixa-2 px-4 py-3 text-[15px] leading-[1.4] text-white">{erro}</p>
      )}
    </form>
  );
}
