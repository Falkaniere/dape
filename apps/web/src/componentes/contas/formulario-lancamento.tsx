'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Botao } from '../botao';
import { BOTAO_TEXTO, CAMPO, ROTULO, TITULO_SECAO } from '../estilos';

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
      <h2 id="titulo-lancamento" className={TITULO_SECAO}>Lançar um gasto ou uma entrada</h2>
      <form onSubmit={(e) => void salvar(e)} className="flex flex-col gap-2">
        <label htmlFor="tipo" className={ROTULO}>Tipo</label>
        <select id="tipo" className={CAMPO} name="tipo" defaultValue="despesa">
          <option value="despesa">Gasto</option>
          <option value="receita">Entrada</option>
        </select>
        <label htmlFor="valor" className={ROTULO}>Valor</label>
        <input id="valor" className={CAMPO} name="valor" inputMode="decimal" placeholder="84,90" required />
        <label htmlFor="descricao" className={ROTULO}>O que foi</label>
        <input id="descricao" className={CAMPO} name="descricao" defaultValue={descricaoInicial} required />
        <label htmlFor="meio" className={ROTULO}>Conta ou cartão</label>
        <select id="meio" className={CAMPO} name="meio" defaultValue="">
          <option value="" disabled>Escolha…</option>
          {meios.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
        <label htmlFor="data" className={ROTULO}>Quando (opcional)</label>
        <input id="data" className={CAMPO} name="data" placeholder="hoje, ontem ou 28/12" />
        <label htmlFor="parcelas" className={ROTULO}>Parcelas (opcional)</label>
        <input id="parcelas" className={CAMPO} name="parcelas" placeholder="10x" />
        <label htmlFor="juros" className={ROTULO}>Juros (opcional)</label>
        <input id="juros" className={CAMPO} name="juros" placeholder="2% ao mês" />
        <Botao type="submit" className="mt-2 h-[52px] text-lg" disabled={enviando}>Salvar</Botao>
        {duplicata && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-ceu px-4 py-3">
            <p className="m-0">Parece que isso já foi lançado: {duplicata.join(' ')}</p>
            <Botao type="button" onClick={(ev) => void salvar({ preventDefault: () => undefined, currentTarget: ev.currentTarget.form } as unknown as FormEvent<HTMLFormElement>, true)}>
              Lançar mesmo assim
            </Botao>
          </div>
        )}
        {erro !== null && <p role="alert" className="rounded-xl bg-ceu px-4 py-3">{erro}</p>}
      </form>
      {criado && !desfeito && (
        <div role="status" className="flex flex-col gap-1 rounded-2xl bg-ceu p-4">
          <p className="m-0 font-bold">Salvei: {criado.resumo}</p>
          {criado.efeitos.map((ef) => <p key={ef} className="m-0 text-[15px] text-texto-2">{ef}</p>)}
          <button type="button" onClick={() => void desfazer()} className={BOTAO_TEXTO}>Desfazer</button>
        </div>
      )}
      {desfeito && <p role="status" className="text-texto-2">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
    </section>
  );
}
