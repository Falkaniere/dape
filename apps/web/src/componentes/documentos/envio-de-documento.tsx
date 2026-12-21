'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormularioLancamento } from '../contas/formulario-lancamento';
import type { OpcaoDeMeio } from '../contas/formulario-lancamento';
import { Botao } from '../botao';
import { CAMPO, ROTULO } from '../estilos';
import { RevisaoLote } from './revisao-lote';
import type { LoteParaRevisar } from './revisao-lote';
import { SeletorArquivo } from './seletor-arquivo';

type Resposta = ({ tipo: 'lote' } & LoteParaRevisar) | { tipo: 'falha'; texto: string } | { tipo: 'nao_encontrado' } | { erro: { mensagem: string } };

/** Foto ou PDF → upload → leitura pela IA → revisão do lote. Falha de IA abre o formulário manual. */
export function EnvioDeDocumento({ meios, enviar = (...a) => fetch(...a) }: { meios: OpcaoDeMeio[]; enviar?: typeof fetch }) {
  const router = useRouter();
  const [meioId, setMeioId] = useState('');
  const [documentoId, setDocumentoId] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [lote, setLote] = useState<LoteParaRevisar | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  async function ler(id: string) {
    setLendo(true);
    setFalha(null);
    const r = await enviar(`/api/documentos/${id}/processar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ meio_id: meioId === '' ? null : meioId }) });
    const json = (await r.json()) as Resposta;
    setLendo(false);
    if ('erro' in json) setFalha(json.erro.mensagem);
    else if (json.tipo === 'lote') setLote(json);
    else if (json.tipo === 'falha') setFalha(json.texto);
    else setFalha('Não encontrei esse arquivo.');
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="meio-do-documento" className={ROTULO}>De qual conta ou cartão é o documento?</label>
      <select id="meio-do-documento" className={CAMPO} value={meioId} onChange={(e) => setMeioId(e.target.value)}>
        <option value="">Não sei (eu pergunto depois)</option>
        {meios.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
      </select>
      <SeletorArquivo enviar={enviar} aoEnviar={(id) => setDocumentoId(id)} />
      {documentoId !== null && lote === null && !lendo && <Botao type="button" className="h-12" onClick={() => void ler(documentoId)}>Ler o documento</Botao>}
      {lendo && <p role="status" className="text-texto-2">Lendo o documento…</p>}
      {falha !== null && (
        <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
          <p role="alert">{falha}</p>
          <FormularioLancamento meios={meios} aoMudar={() => router.refresh()} />
        </section>
      )}
      {lote !== null && <RevisaoLote lote={lote} aoDecidir={() => router.refresh()} />}
    </div>
  );
}
