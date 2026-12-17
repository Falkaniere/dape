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

  return (
    <form onSubmit={etapa === 'email' ? enviarEmail : enviarCodigo} noValidate className="flex flex-col gap-4">
      {etapa === 'email' ? (
        <>
          <p>Sem senha: você recebe um código de 6 números no e-mail.</p>
          <label htmlFor="email">Seu e-mail</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={enviando}>Enviar código</button>
        </>
      ) : (
        <>
          <p>Enviamos um código para {email.trim()}.</p>
          <label htmlFor="codigo">Código de 6 números</label>
          <input
            id="codigo" inputMode="numeric" autoComplete="one-time-code" value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
          />
          <button type="submit" disabled={enviando}>Entrar</button>
          <button type="button" onClick={() => { setEtapa('email'); setCodigo(''); setErro(null); }}>Usar outro e-mail</button>
        </>
      )}
      {erro !== null && <p role="alert">{erro}</p>}
    </form>
  );
}
