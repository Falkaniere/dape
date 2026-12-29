'use client';

import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { pdfNeedsPassword } from '../../client/pdf/unlock';
import { requestJson } from '../../client/request-json';
import { UnlockPdf } from './unlock-pdf';
import { LABEL, TITLE_SECAO } from '../styles';

interface Props {
  onSend?: (documentId: string) => void;
  /** The file was sent before and its review can be opened again. Without a listener, the message points to the chat. */
  onDuplicate?: (batchId: string) => void;
  onBusyChange?: (busy: boolean) => void;
  /** Another step is still working on the previous file. */
  disabled?: boolean;
  /** Only where the account or card can be chosen: the sign of the amounts depends on it. */
  spreadsheets?: boolean;
  send?: typeof fetch;
  needsPassword?: (bytes: Uint8Array) => Promise<boolean>;
}

const isPdf = (b: Uint8Array): boolean => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

const IMAGES_AND_PDF = 'image/jpeg,image/png,image/webp,application/pdf';
/** The old .xls can be chosen too: the server says what to do with it. Windows calls a CSV "ms-excel". */
const SPREADSHEETS = '.csv,.xlsx,.xls,text/csv,text/comma-separated-values,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Picks a photo, PDF or spreadsheet. A password-protected PDF is unlocked in the browser before anything is sent. */
export function FileSelector({ onSend, onDuplicate, onBusyChange, disabled = false, spreadsheets = true, send = (...a) => fetch(...a), needsPassword = (b) => pdfNeedsPassword(b) }: Props) {
  const [locked, setLocked] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function changeBusy(value: boolean) {
    setBusy(value);
    onBusyChange?.(value);
  }

  async function upload(bytes: Uint8Array, name: string) {
    changeBusy(true);
    setMessage(null);
    const body = new FormData();
    body.append('file', new File([bytes as BlobPart], name));
    const r = await requestJson<{ document_id: string; duplicate: boolean; batch_id: string | null; message: string }>(send, '/api/documents', { method: 'POST', body: body });
    const json = r.body;
    changeBusy(false);
    if (r.status === 201 && json.document_id) {
      setMessage('Recebi o arquivo.');
      onSend?.(json.document_id);
    } else if (r.status === 200 && json.duplicate) {
      if (!json.batch_id) setMessage(json.message ?? 'Este arquivo já foi enviado.');
      else if (onDuplicate) onDuplicate(json.batch_id);
      else setMessage('Você já enviou este arquivo. Para rever os lançamentos, envie de novo pela Conversa.');
    } else setMessage(json.error?.message ?? 'Não deu para enviar agora.');
  }

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    input.value = ''; // the same file can be chosen again
    if (isPdf(bytes) && (await needsPassword(bytes))) setLocked({ bytes, name: file.name });
    else await upload(bytes, file.name);
  }

  return (
    <section aria-labelledby="title-file" className="flex flex-col gap-3">
      <h2 id="title-file" className={TITLE_SECAO}>{spreadsheets ? 'Enviar foto, PDF ou planilha' : 'Enviar foto ou PDF'}</h2>
      <label htmlFor="file" className={LABEL}>{spreadsheets ? 'Escolha uma foto, um PDF ou uma planilha' : 'Escolha uma foto ou um PDF'}</label>
      <input id="file" type="file" accept={spreadsheets ? `${IMAGES_AND_PDF},${SPREADSHEETS}` : IMAGES_AND_PDF} disabled={busy || disabled} onChange={(e) => void choose(e)}
        className="block w-full text-[15px] text-plum file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-accent file:px-4 file:font-bold file:text-plum"
      />
      {locked !== null && (
        <UnlockPdf
          bytes={locked.bytes}
          onUnlock={(free) => {
            const { name } = locked;
            setLocked(null);
            void upload(free, name);
          }}
        />
      )}
      {message !== null && <p role="status" className="text-muted">{message}</p>}
    </section>
  );
}
