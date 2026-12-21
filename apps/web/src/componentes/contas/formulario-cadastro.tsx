'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Botao } from '../botao';
import { CAMPO, ROTULO } from '../estilos';

type TipoDeCadastro = 'contas' | 'cartoes' | 'compromissos';

interface Campo {
  nome: string;
  rotulo: string;
  tipo?: 'texto' | 'numero' | 'select';
  opcoes?: { valor: string; rotulo: string }[];
  placeholder?: string;
}

const CAMPOS: Record<TipoDeCadastro, { titulo: string; botao: string; campos: Campo[] }> = {
  contas: {
    titulo: 'Nova conta', botao: 'Salvar conta',
    campos: [
      { nome: 'nome', rotulo: 'Nome da conta' },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: [
        { valor: 'corrente', rotulo: 'Conta corrente' }, { valor: 'poupanca', rotulo: 'Poupança' }, { valor: 'dinheiro', rotulo: 'Dinheiro' },
        { valor: 'reserva', rotulo: 'Reserva' },
      ] },
    ],
  },
  cartoes: {
    titulo: 'Novo cartão', botao: 'Salvar cartão',
    campos: [
      { nome: 'nome', rotulo: 'Nome do cartão' },
      { nome: 'dia_fechamento', rotulo: 'Dia que a fatura fecha', tipo: 'numero' },
      { nome: 'dia_vencimento', rotulo: 'Dia que a fatura vence', tipo: 'numero' },
      { nome: 'conta_pagamento_id', rotulo: 'Paga pela conta', tipo: 'select' },
    ],
  },
  compromissos: {
    titulo: 'Nova conta a pagar', botao: 'Salvar conta a pagar',
    campos: [
      { nome: 'descricao', rotulo: 'O que é' },
      { nome: 'valor_texto', rotulo: 'Valor', placeholder: '310' },
      { nome: 'recorrencia', rotulo: 'Quando se repete', tipo: 'select', opcoes: [
        { valor: 'mensal', rotulo: 'Todo mês' }, { valor: 'anual', rotulo: 'Todo ano' }, { valor: 'unica', rotulo: 'Só uma vez' },
      ] },
      { nome: 'dia_vencimento', rotulo: 'Dia do vencimento', tipo: 'numero' },
      { nome: 'mes_vencimento', rotulo: 'Mês (só se for anual, de 1 a 12)', tipo: 'numero' },
    ],
  },
};

interface Props {
  tipo: TipoDeCadastro;
  contas?: { id: string; nome: string }[];
  aoMudar?: () => void;
  enviar?: typeof fetch;
}

export function FormularioCadastro({ tipo, contas = [], aoMudar, enviar = (...a) => fetch(...a) }: Props) {
  const chave = useRef(crypto.randomUUID());
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const def = CAMPOS[tipo];

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;
    const f = new FormData(e.currentTarget);
    const corpo: Record<string, unknown> = { idempotency_key: chave.current };
    for (const c of def.campos) {
      const v = String(f.get(c.nome) ?? '').trim();
      if (v === '') continue;
      corpo[c.nome] = c.tipo === 'numero' ? Number(v) : v;
    }
    setEnviando(true);
    setErro(null);
    setOk(false);
    const r = await enviar(`/api/cadastros/${tipo}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const resposta = (await r.json()) as { erro?: { mensagem: string } };
    setEnviando(false);
    if (r.ok) {
      setOk(true);
      chave.current = crypto.randomUUID();
      (e.target as HTMLFormElement).reset?.();
      aoMudar?.();
    } else setErro(resposta.erro?.mensagem ?? 'Não deu para salvar agora.');
  }

  return (
    <form onSubmit={(e) => void salvar(e)} className="flex flex-col gap-2 rounded-2xl bg-white p-4" aria-label={def.titulo}>
      <h3 className="m-0 font-titulo text-lg font-bold">{def.titulo}</h3>
      {def.campos.map((c) => {
        const id = `${tipo}-${c.nome}`;
        const opcoes = c.nome === 'conta_pagamento_id' ? contas.map((x) => ({ valor: x.id, rotulo: x.nome })) : c.opcoes;
        return (
          <div key={c.nome} className="flex flex-col gap-1">
            <label htmlFor={id} className={ROTULO}>{c.rotulo}</label>
            {c.tipo === 'select' ? (
              <select id={id} className={CAMPO} name={c.nome} defaultValue={opcoes?.[0]?.valor ?? ''}>
                {opcoes?.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
              </select>
            ) : (
              <input id={id} className={CAMPO} name={c.nome} inputMode={c.tipo === 'numero' ? 'numeric' : 'text'} placeholder={c.placeholder} />
            )}
          </div>
        );
      })}
      <Botao type="submit" className="mt-2 h-12" disabled={enviando}>{def.botao}</Botao>
      {ok && <p role="status" className="text-verde font-bold">Salvo.</p>}
      {erro !== null && <p role="alert" className="rounded-xl bg-ceu px-4 py-3">{erro}</p>}
    </form>
  );
}
