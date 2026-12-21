'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { criarAutenticadorSupabase } from '../../cliente/autenticador-supabase';
import type { Autenticador } from '../../cliente/autenticador';
import { Botao } from '../botao';
import { CAMPO, ROTULO, TITULO_SECAO } from '../estilos';

interface Props {
  email: string;
  enviar?: typeof fetch;
  autenticador?: Autenticador;
  aoExcluir?: () => void;
}

/** Zona de perigo: digitar "excluir" e reconfirmar com o código enviado ao e-mail da conta. Irreversível. */
export function ExcluirConta({ email, enviar = (...a) => fetch(...a), autenticador, aoExcluir = () => window.location.assign('/entrar') }: Props) {
  const [confirmacao, setConfirmacao] = useState('');
  const [codigo, setCodigo] = useState('');
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const autenticar = autenticador ?? criarAutenticadorSupabase();
  const palavraCerta = confirmacao.trim().toLowerCase() === 'excluir';

  async function pedirCodigo() {
    setOcupado(true);
    setErro(null);
    const r = await autenticar.enviarCodigo(email);
    setOcupado(false);
    if (r.ok) setCodigoEnviado(true);
    else setErro(r.mensagem);
  }

  async function excluir(e: FormEvent) {
    e.preventDefault();
    if (!palavraCerta || !/^\d{6}$/.test(codigo) || ocupado) return;
    setOcupado(true);
    setErro(null);
    const r = await enviar('/api/conta/excluir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmacao, codigo }) });
    setOcupado(false);
    if (r.ok) aoExcluir();
    else setErro(((await r.json()) as { erro?: { mensagem: string } }).erro?.mensagem ?? 'Não deu para excluir agora.');
  }

  return (
    <form onSubmit={(e) => void excluir(e)} aria-labelledby="titulo-excluir" className="flex flex-col gap-3 rounded-2xl border-2 border-ameixa bg-white p-4">
      <h2 id="titulo-excluir" className={TITULO_SECAO}>Excluir minha conta</h2>
      <p className="m-0 leading-[1.4]">Isso apaga todos os seus dados e arquivos e não dá para desfazer. Baixe uma cópia antes, se quiser.</p>
      <label htmlFor="confirmacao-exclusao" className={ROTULO}>Digite &quot;excluir&quot; para confirmar</label>
      <input id="confirmacao-exclusao" value={confirmacao} autoComplete="off" onChange={(e) => setConfirmacao(e.target.value)} className={CAMPO} />
      {!codigoEnviado ? (
        <Botao type="button" disabled={!palavraCerta || ocupado} onClick={() => void pedirCodigo()}>Enviar código para meu e-mail</Botao>
      ) : (
        <>
          <label htmlFor="codigo-exclusao" className={ROTULO}>Código de 6 dígitos enviado para {email}</label>
          <input id="codigo-exclusao" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} className={CAMPO} />
          <Botao type="submit" disabled={!palavraCerta || codigo.length !== 6 || ocupado}>Excluir tudo e sair</Botao>
        </>
      )}
      {erro !== null && <p role="alert" className="rounded-xl bg-ceu px-4 py-3">{erro}</p>}
    </form>
  );
}
