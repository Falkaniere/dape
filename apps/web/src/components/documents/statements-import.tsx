'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { CategoryOption } from '@/categories';
import { requestJson } from '../../client/request-json';
import type { Statement } from '../../client/statements/read-statement';
import { Button } from '../button';
import type { NamedRecord } from '../first-run/statement-card-step';
import { BUTTON_CONTORNO, CARD } from '../styles';
import { StatementsIntro } from './statements-intro';
import { StatementsPayment } from './statements-payment';
import { StatementsPicker } from './statements-picker';
import type { StatementsRead } from './statements-picker';
import { StatementsReview } from './statements-review';

interface Props {
  accounts: NamedRecord[];
  cards: NamedRecord[];
  categories: readonly CategoryOption[];
  /** Read before and never decided, oldest first. */
  pending: readonly Statement[];
  send?: typeof fetch;
}

type Stage =
  | { type: 'choose' }
  | { type: 'review'; statements: readonly Statement[] }
  | { type: 'payment'; batchIds: readonly string[] }
  | { type: 'finishing'; batchIds: readonly string[]; error: string | null }
  | { type: 'nothing' };

const oldestFirst = (statements: readonly Statement[]): Statement[] => [...statements].sort((a, b) => (a.statementMonth < b.statementMonth ? -1 : 1));

/** Up to 3 card statements → a review for each → which were paid → what they show, in the Conversa. */
export function StatementsImport({ accounts, cards, categories, pending, send: given = (...a) => fetch(...a) }: Props) {
  const router = useRouter();
  const [send] = useState(() => given);
  const [stage, setStage] = useState<Stage>({ type: 'choose' });
  const [alreadyRecorded, setAlreadyRecorded] = useState<readonly string[]>([]);
  const [notices, setNotices] = useState<readonly string[]>([]);

  function start({ statements, recorded, notices: left }: StatementsRead) {
    setNotices(left);
    setAlreadyRecorded(recorded);
    setStage(statements.length === 0 ? { type: 'payment', batchIds: recorded } : { type: 'review', statements: oldestFirst(statements) });
  }

  function afterReview(recorded: string[]) {
    const batchIds = [...alreadyRecorded, ...recorded];
    setNotices([]);
    setStage(batchIds.length === 0 ? { type: 'nothing' } : { type: 'payment', batchIds });
  }

  async function finish(batchIds: readonly string[]) {
    setStage({ type: 'finishing', batchIds, error: null });
    const r = await requestJson(send, '/api/spending/habits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ batch_ids: batchIds }) });
    if (r.ok) router.push('/chat');
    else setStage({ type: 'finishing', batchIds, error: r.body.error?.message ?? 'As faturas foram anotadas, mas não deu para mostrar o resultado agora.' });
  }

  return (
    <div className="flex flex-col gap-4">
      {notices.length > 0 && <div role="alert" className="flex flex-col gap-1 rounded-xl bg-white px-4 py-3">{notices.map((n) => <p key={n} className="m-0 break-words">{n}</p>)}</div>}
      {stage.type === 'choose' && (
        <>
          <StatementsIntro />
          {pending.length > 0 && (
            <div className={CARD}>
              <p className="m-0">{pending.length === 1 ? 'Você tem 1 fatura lida que falta conferir.' : `Você tem ${pending.length} faturas lidas que falta conferir.`}</p>
              <Button type="button" className="min-h-12" onClick={() => setStage({ type: 'review', statements: pending })}>Continuar a conferência</Button>
            </div>
          )}
          <StatementsPicker send={send} onRead={start} />
        </>
      )}
      {stage.type === 'review' && <StatementsReview statements={stage.statements} accounts={accounts} cards={cards} categories={categories} send={send} onDone={afterReview} />}
      {stage.type === 'payment' && <StatementsPayment batchIds={stage.batchIds} send={send} onDone={() => void finish(stage.batchIds)} />}
      {stage.type === 'finishing' && (stage.error === null ? <p role="status" className="m-0">Montando o seu resultado…</p> : (
        <div className={CARD}>
          <p role="alert" className="m-0">{stage.error}</p>
          <Button type="button" className="min-h-12" onClick={() => void finish(stage.batchIds)}>Tentar de novo</Button>
          <Link href="/chat" className={BUTTON_CONTORNO}>Voltar para a Conversa</Link>
        </div>
      ))}
      {stage.type === 'nothing' && (
        <div className={CARD}>
          <p className="m-0">Nenhuma fatura foi anotada, então nada mudou na sua projeção.</p>
          <Link href="/chat" className={BUTTON_CONTORNO}>Voltar para a Conversa</Link>
        </div>
      )}
    </div>
  );
}
