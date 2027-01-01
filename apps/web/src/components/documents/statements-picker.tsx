'use client';

import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { pdfNeedsPassword } from '../../client/pdf/unlock';
import { readStatement } from '../../client/statements/read-statement';
import type { Statement } from '../../client/statements/read-statement';
import { BUTTON_TEXT, CARD, LABEL } from '../styles';
import { UnlockPdf } from './unlock-pdf';

export const MAX_STATEMENTS = 3;

export interface StatementsRead {
  statements: Statement[];
  /** Batches already reviewed before. */
  recorded: string[];
  /** What was left out, and why. */
  notices: string[];
}

interface Props {
  onRead: (r: StatementsRead) => void;
  send: typeof fetch;
  needsPassword?: (bytes: Uint8Array) => Promise<boolean>;
}

interface Locked {
  name: string;
  bytes: Uint8Array;
  answer: (bytes: Uint8Array | null) => void;
}

/** Up to 3 files, read one at a time. One that fails does not lose the others. */
export function StatementsPicker({ onRead, send, needsPassword = (b) => pdfNeedsPassword(b) }: Props) {
  const [progress, setProgress] = useState<string | null>(null);
  const [locked, setLocked] = useState<Locked | null>(null);
  const [notices, setNotices] = useState<string[]>([]);

  const unlock = (file: { name: string; bytes: Uint8Array }) => new Promise<Uint8Array | null>((resolve) => {
    setLocked({ ...file, answer: (bytes) => { setLocked(null); resolve(bytes); } });
  });

  async function read(files: File[]) {
    const statements = new Map<string, Statement>();
    const recorded: string[] = [];
    const left: string[] = [];
    for (const [i, file] of files.entries()) {
      setProgress(`Lendo ${i + 1} de ${files.length}…`);
      const r = await readStatement(file, { send, needsPassword, unlock }).catch(() => ({ type: 'left_out' as const, reason: 'não deu para ler agora.' }));
      if (r.type === 'recorded') recorded.push(r.batchId);
      else if (r.type === 'left_out') left.push(`${file.name}: ${r.reason}`);
      else if (statements.has(r.statement.statementMonth)) left.push(`${file.name}: vence no mesmo mês de outra que você enviou. Se for de outro cartão, envie separada.`);
      else statements.set(r.statement.statementMonth, r.statement);
    }
    setProgress(null);
    if (statements.size + recorded.length === 0) return setNotices(left);
    onRead({ statements: [...statements.values()], recorded: [...new Set(recorded)], notices: left });
  }

  function choose(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = ''; // the same files can be chosen again
    if (files.length === 0) return;
    if (files.length > MAX_STATEMENTS) return setNotices([`Escolha até ${MAX_STATEMENTS} arquivos, um para cada fatura.`]);
    setNotices([]);
    void read(files);
  }

  return (
    <div className={CARD}>
      <label htmlFor="statements" className={LABEL}>Escolha até 3 faturas do mesmo cartão</label>
      <p id="statements-hint" className="m-0 text-[15px] leading-[1.4] text-muted">Um PDF ou uma foto para cada fatura já fechada. Com 1 ou 2 também dá para começar.</p>
      <input id="statements" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" aria-describedby="statements-hint" disabled={progress !== null} onChange={choose}
        className="block w-full text-[15px] text-plum file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-accent file:px-4 file:font-bold file:text-plum"
      />
      {progress !== null && locked === null && <p role="status" className="m-0 text-muted">{progress}</p>}
      {locked !== null && (
        <>
          <p className="m-0 font-bold break-words">{locked.name}</p>
          <UnlockPdf bytes={locked.bytes} onUnlock={locked.answer} />
          <button type="button" className={BUTTON_TEXT} onClick={() => locked.answer(null)}>Deixar esta de fora</button>
        </>
      )}
      {notices.length > 0 && <div role="alert" className="flex flex-col gap-1">{notices.map((n) => <p key={n} className="m-0 break-words">{n}</p>)}</div>}
    </div>
  );
}
