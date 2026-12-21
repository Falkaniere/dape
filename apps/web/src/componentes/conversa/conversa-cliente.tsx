'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ReactNode } from 'react';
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
interface Props {
  mensagens: MensagemDaTela[];
  meios: OpcaoDeMeio[];
  enviar?: typeof fetch;
  /** Painel aberto pelo clipe (foto ou PDF). */
  anexo?: ReactNode;
}

export function ConversaCliente({ mensagens, meios, enviar = (...a) => fetch(...a), anexo }: Props) {
  const router = useRouter();
  const [pensando, setPensando] = useState(false);
  const [pendente, setPendente] = useState<string | null>(null);
  const [falha, setFalha] = useState<{ texto: string; descricao: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [anexoAberto, setAnexoAberto] = useState(false);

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
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-end gap-2.5 px-5 pt-2 pb-4">
        <ListaMensagens mensagens={mensagens} aoMudar={() => router.refresh()} />
        {pendente !== null && <p className="max-w-[270px] self-end rounded-[18px_18px_4px_18px] bg-ameixa px-4 py-3 leading-[1.4] whitespace-pre-wrap text-white">{pendente}</p>}
        {pensando && <p role="status" className="self-start text-texto-2">Pensando…</p>}
        {erro !== null && <p role="alert" className="rounded-xl bg-white px-4 py-3">{erro}</p>}
        {falha !== null && (
          <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
            <p role="alert">{falha.texto}</p>
            <FormularioLancamento meios={meios} descricaoInicial={falha.descricao} aoMudar={() => router.refresh()} />
          </section>
        )}
      </div>
      <div className="sticky bottom-[72px] z-[5] lg:bottom-0">
        {anexoAberto && anexo !== undefined && <div className="max-h-[60dvh] overflow-y-auto border-t border-linha bg-nevoa px-5 py-4">{anexo}</div>}
        <CampoMensagem
          aoEnviar={(t) => void aoEnviar(t)} desabilitado={pensando}
          {...(anexo !== undefined ? { aoAnexar: () => setAnexoAberto((a) => !a), anexoAberto } : {})}
        />
      </div>
    </div>
  );
}
