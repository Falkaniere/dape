'use client';

import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { passwordPdfNeeds } from '../../client/pdf/unlock';
import { UnlockPdf } from './unlock-pdf';
import { Label, TITLE_SECTION } from '../styles';

interface Props {
  toSend?: (documentId: string) => void;
  send?: typeof fetch;
  passwordNeeds?: (bytes: Uint8Array) => Promise<boolean>;
}

const isPdf = (b: Uint8Array): boolean => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

/** Picks a photo or PDF. A password-protected PDF is unlocked in the browser before anything is sent. */
export function SelectorFile({ toSend, send = (...a) => fetch(...a), passwordNeeds = (b) => passwordPdfNeeds(b) }: Props) {
  const [blocked, setBlocked] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function climb(bytes: Uint8Array, name: string) {
    setBusy(true);
    setMessage(null);
    const body = new FormData();
    body.append('file', new File([bytes as BlobPart], name));
    const r = await send('/api/documents', { method: 'POST', body: body });
    const json = (await r.json()) as { document_id?: string; duplicate?: boolean; message?: string; error?: { message: string } };
    setBusy(false);
    if (r.status === 201 && json.document_id) {
      setMessage('Recebi o arquivo.');
      toSend?.(json.document_id);
    } else if (r.status === 200 && json.duplicate) setMessage(json.message ?? 'Este arquivo já foi enviado.');
    else setMessage(json.error?.message ?? 'Não deu para enviar agora.');
  }

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isPdf(bytes) && (await passwordNeeds(bytes))) setBlocked({ bytes, name: file.name });
    else await climb(bytes, file.name);
  }

  return (
    <section aria-labelledby="title-file" className="flex flex-col gap-3">
      <h2 id="title-file" className={TITLE_SECTION}>Enviar foto ou PDF</h2>
      <label htmlFor="file" className={Label}>Escolha uma foto ou um PDF</label>
      <input id="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={(e) => void choose(e)}
        className="block w-full text-[15px] text-plum file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-highlight file:px-4 file:font-bold file:text-plum"
      />
      {blocked !== null && (
        <UnlockPdf
          bytes={blocked.bytes}
          toUnlock={(free) => {
            const { name } = blocked;
            setBlocked(null);
            void climb(free, name);
          }}
        />
      )}
      {message !== null && <p role="status" className="text-text-2">{message}</p>}
    </section>
  );
}
