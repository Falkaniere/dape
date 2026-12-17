'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Botao } from '../botao';

export interface OpcaoDeMeio {
  id: string;
  nome: string;
  tipo: 'conta' | 'cartao';
}

interface Props {
  meios: OpcaoDeMeio[];
  aoMudar?: () => void;
  enviar?: typeof fetch;
  /** Texto original da conversa, quando a IA falhou: preenche "O que foi". */
  descricaoInicial?: string;
}

interface Criado {
  lancamentoId: string;
  resumo: string;
  efeitos: string[];
}

/**
 * Formulário manual: mesma entrada da IA (`EntradaLancamento`), enviada para POST /api/lancamentos, que cria a proposta
 * e confirma em seguida. A `idempotency_key` fica estável por tentativa: clique duplo cria 1 lançamento só.
 */
export function FormularioLancamento({ meios, aoMudar, enviar = (...a) => fetch(...a), descricaoInicial = '' }: Props) {
  const chave = useRef(crypto.randomUUID());
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [duplicata, setDuplicata] = useState<string[] | null>(null);
  const [criado, setCriado] = useState<Criado | null>(null);
  const [desfeito, setDesfeito] = useState(false);

  async function salvar(e: FormEvent<HTMLFormElement>, confirmarMesmoAssim = false) {
    e.preventDefault();
    if (enviando) return;
    const f = new FormData(e.currentTarget);
    const texto = (k: string) => String(f.get(k) ?? '').trim() || null;
    setEnviando(true);
    setErro(null);
    setDuplicata(null);
    const r = await enviar('/api/lancamentos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: chave.current, confirmar_mesmo_assim: confirmarMesmoAssim, tipo: texto('tipo'), valor_texto: String(f.get('valor') ?? ''),
        descricao: String(f.get('descricao') ?? ''), data_texto: texto('data'), meio_id: texto('meio'), destino_id: null, parcelas_texto: texto('parcelas'),
        juros_texto: texto('juros'), categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null,
      }),
    });
    const corpo = (await r.json()) as {
      lancamento_id?: string; resumo?: string; efeitos?: string[]; erro?: { mensagem: string }; suspeitas?: string[];
    };
    setEnviando(false);
    if (r.status === 201 || r.status === 200) {
      setCriado({ lancamentoId: corpo.lancamento_id ?? '', resumo: corpo.resumo ?? '', efeitos: corpo.efeitos ?? [] });
      setDesfeito(false);
      chave.current = crypto.randomUUID();
      aoMudar?.();
    } else if (r.status === 409 && corpo.suspeitas) setDuplicata(corpo.suspeitas);
    else setErro(corpo.erro?.mensagem ?? 'Não deu para salvar agora.');
  }

  async function desfazer() {
    if (!criado) return;
    const r = await enviar(`/api/lancamentos/${criado.lancamentoId}/desfazer`, { method: 'POST' });
    if (r.ok) {
      setDesfeito(true);
      aoMudar?.();
    } else setErro('Não deu para desfazer agora.');
  }

  return (
    <section aria-labelledby="titulo-lancamento" className="flex flex-col gap-3">
      <h2 id="titulo-lancamento" className="font-titulo text-xl font-bold">Lançar um gasto ou uma entrada</h2>
      <form onSubmit={(e) => void salvar(e)} className="flex flex-col gap-3">
        <label htmlFor="tipo">Tipo</label>
        <select id="tipo" name="tipo" defaultValue="despesa">
          <option value="despesa">Gasto</option>
          <option value="receita">Entrada</option>
        </select>
        <label htmlFor="valor">Valor</label>
        <input id="valor" name="valor" inputMode="decimal" placeholder="84,90" required />
        <label htmlFor="descricao">O que foi</label>
        <input id="descricao" name="descricao" defaultValue={descricaoInicial} required />
        <label htmlFor="meio">Conta ou cartão</label>
        <select id="meio" name="meio" defaultValue="">
          <option value="" disabled>Escolha…</option>
          {meios.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
        <label htmlFor="data">Quando (opcional)</label>
        <input id="data" name="data" placeholder="hoje, ontem ou 28/12" />
        <label htmlFor="parcelas">Parcelas (opcional)</label>
        <input id="parcelas" name="parcelas" placeholder="10x" />
        <label htmlFor="juros">Juros (opcional)</label>
        <input id="juros" name="juros" placeholder="2% ao mês" />
        <Botao type="submit" disabled={enviando}>Salvar</Botao>
        {duplicata && (
          <div role="alert">
            <p>Parece que isso já foi lançado: {duplicata.join(' ')}</p>
            <Botao type="button" onClick={(ev) => void salvar({ preventDefault: () => undefined, currentTarget: ev.currentTarget.form } as unknown as FormEvent<HTMLFormElement>, true)}>
              Lançar mesmo assim
            </Botao>
          </div>
        )}
        {erro !== null && <p role="alert">{erro}</p>}
      </form>
      {criado && !desfeito && (
        <div role="status" className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="font-bold">Salvei: {criado.resumo}</p>
          {criado.efeitos.map((ef) => <p key={ef} className="text-sm text-[var(--cor-texto-2)]">{ef}</p>)}
          <Botao type="button" onClick={() => void desfazer()}>Desfazer</Botao>
        </div>
      )}
      {desfeito && <p role="status">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
    </section>
  );
}
