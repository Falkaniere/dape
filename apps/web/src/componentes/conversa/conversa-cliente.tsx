'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormularioLancamento } from '../contas/formulario-lancamento';
import type { OpcaoDeMeio } from '../contas/formulario-lancamento';
import { CampoMensagem } from './campo-mensagem';
import { ListaMensagens } from './lista-mensagens';
import type { MensagemDaTela } from './lista-mensagens';

type Resultado =
  | { tipo: 'resposta' }
  | { tipo: 'falha'; texto: string; formulario: { descricao: string } }
  | { erro: { mensagem: string } };

async function lerUltimaLinha(r: Response): Promise<Resultado> {
  const linhas = (await r.text()).split('\n').filter((l) => l.trim() !== '');
  const ultima = linhas.at(-1);
  return ultima === undefined ? { erro: { mensagem: 'Sem resposta.' } } : (JSON.parse(ultima) as Resultado);
}

/** Conversa: envia para /api/chat (NDJSON), mostra "pensando" e recarrega do banco. Falha de IA → formulário manual preenchido. */
export function ConversaCliente({ mensagens, meios, enviar = (...a) => fetch(...a) }: { mensagens: MensagemDaTela[]; meios: OpcaoDeMeio[]; enviar?: typeof fetch }) {
  const router = useRouter();
  const [pensando, setPensando] = useState(false);
  const [pendente, setPendente] = useState<string | null>(null);
  const [falha, setFalha] = useState<{ texto: string; descricao: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function aoEnviar(texto: string) {
    setPensando(true);
    setPendente(texto);
    setFalha(null);
    setErro(null);
    try {
      const r = await enviar('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto }) });
      const resultado = await lerUltimaLinha(r);
      if ('erro' in resultado) setErro(resultado.erro.mensagem);
      else if (resultado.tipo === 'falha') setFalha({ texto: resultado.texto, descricao: resultado.formulario.descricao });
      router.refresh();
    } catch {
      setFalha({ texto: 'Não consegui ler agora.', descricao: texto });
    } finally {
      setPensando(false);
      setPendente(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ListaMensagens mensagens={mensagens} aoMudar={() => router.refresh()} />
      {pendente !== null && <p className="self-end rounded-2xl bg-[var(--cor-destaque)] px-4 py-2">{pendente}</p>}
      {pensando && <p role="status" className="text-[var(--cor-texto-2)]">Pensando…</p>}
      {erro !== null && <p role="alert">{erro}</p>}
      {falha !== null && (
        <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm">
          <p role="alert">{falha.texto}</p>
          <FormularioLancamento meios={meios} descricaoInicial={falha.descricao} aoMudar={() => router.refresh()} />
        </section>
      )}
      <CampoMensagem aoEnviar={(t) => void aoEnviar(t)} desabilitado={pensando} />
    </div>
  );
}
