'use client';

import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { pdfPrecisaDeSenha } from '../../cliente/pdf/desbloquear';
import { DesbloquearPdf } from './desbloquear-pdf';
import { ROTULO, TITULO_SECAO } from '../estilos';

interface Props {
  aoEnviar?: (documentoId: string) => void;
  enviar?: typeof fetch;
  precisaDeSenha?: (bytes: Uint8Array) => Promise<boolean>;
}

const ehPdf = (b: Uint8Array): boolean => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

/** Escolhe foto ou PDF. PDF com senha é desbloqueado no navegador antes de qualquer envio. */
export function SeletorArquivo({ aoEnviar, enviar = (...a) => fetch(...a), precisaDeSenha = (b) => pdfPrecisaDeSenha(b) }: Props) {
  const [bloqueado, setBloqueado] = useState<{ bytes: Uint8Array; nome: string } | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function subir(bytes: Uint8Array, nome: string) {
    setOcupado(true);
    setMensagem(null);
    const corpo = new FormData();
    corpo.append('arquivo', new File([bytes as BlobPart], nome));
    const r = await enviar('/api/documentos', { method: 'POST', body: corpo });
    const json = (await r.json()) as { documento_id?: string; duplicado?: boolean; mensagem?: string; erro?: { mensagem: string } };
    setOcupado(false);
    if (r.status === 201 && json.documento_id) {
      setMensagem('Recebi o arquivo.');
      aoEnviar?.(json.documento_id);
    } else if (r.status === 200 && json.duplicado) setMensagem(json.mensagem ?? 'Este arquivo já foi enviado.');
    else setMensagem(json.erro?.mensagem ?? 'Não deu para enviar agora.');
  }

  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    if (ehPdf(bytes) && (await precisaDeSenha(bytes))) setBloqueado({ bytes, nome: arquivo.name });
    else await subir(bytes, arquivo.name);
  }

  return (
    <section aria-labelledby="titulo-arquivo" className="flex flex-col gap-3">
      <h2 id="titulo-arquivo" className={TITULO_SECAO}>Enviar foto ou PDF</h2>
      <label htmlFor="arquivo" className={ROTULO}>Escolha uma foto ou um PDF</label>
      <input id="arquivo" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={ocupado} onChange={(e) => void escolher(e)}
        className="block w-full text-[15px] text-ameixa file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-destaque file:px-4 file:font-bold file:text-ameixa"
      />
      {bloqueado !== null && (
        <DesbloquearPdf
          bytes={bloqueado.bytes}
          aoDesbloquear={(livre) => {
            const { nome } = bloqueado;
            setBloqueado(null);
            void subir(livre, nome);
          }}
        />
      )}
      {mensagem !== null && <p role="status" className="text-texto-2">{mensagem}</p>}
    </section>
  );
}
