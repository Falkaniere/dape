import { z } from 'zod';
import { cardDaysCorrection, monthInWords, nationalBankHolidays } from '@dape/core';
import type { CardDaysRefusal } from '@dape/core';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { CardDaysRepository } from '../../ports/card-days-repository';
import type { Clock } from '../../ports/clock';
import type { OperationRepository } from '../../ports/operation-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import type { SnapshotRepository } from '../../ports/snapshot-repository';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from './handle-registry';

const day = z.number().int().min(1).max(31);
const schema = z.strictObject({ card_id: z.uuid(), closing_day: day, due_day: day });

export interface CardDaysDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  operation: OperationRepository;
  snapshot: SnapshotRepository;
  cardDays: CardDaysRepository;
  clock: Clock;
  ids: () => string;
}

const refuse = (status: number, field: string, message: string): ResponseHttp => ({ status, body: { error: { field, message } } });

const REFUSALS: Record<CardDaysRefusal['type'], (month: string) => string> = {
  paid_statement: (month) => `Com esses dias, as compras de hoje entrariam na fatura de ${month}, que já está paga. Nada mudou. Se o pagamento foi anotado na fatura errada, desfaça em Contas e tente de novo.`,
  recorded_payment: (month) => `A fatura de ${month} tem um pagamento anotado, e compras ou estornos entrariam ou sairiam dela. Nada mudou. Desfaça esse pagamento em Contas, corrija os dias e anote o pagamento de novo.`,
  refund: (month) => `Um estorno sairia da fatura de ${month}, mas a compra dele ficaria. Nada mudou. Desfaça o estorno, corrija os dias e anote o estorno de novo.`,
};

/** POST /api/cards/days: the closing or the due day was registered wrong. What moves is decided by the core; saying it twice changes nothing. */
export async function handleCorrectCardDays(dep: CardDaysDependencies, req: { body: unknown; credentials: RequestCredentials }): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return refuse(401, 'session', 'Entre de novo para continuar.');
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return refuse(422, String(parsed.error.issues[0]?.path[0] ?? 'body'), 'Os dias de fechamento e de vencimento precisam estar entre 1 e 31.');
  const { card_id: cardId, closing_day: closingDay, due_day: dueDay } = parsed.data;

  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    const { snapshot } = await dep.snapshot.load(tx);
    const card = snapshot.cards.find((c) => c.id === cardId && !c.archived);
    if (card === undefined) return refuse(404, 'card_id', 'Não encontrei esse cartão.');
    const days = { closingDay, dueDay };
    const today = dep.clock.today();
    const correction = cardDaysCorrection(snapshot, cardId, days, today, nationalBankHolidays, await dep.cardDays.printedOn(tx, cardId));
    if (!correction.ok) {
      return refuse(409, 'closing_day', REFUSALS[correction.error.type](monthInWords(correction.error.referenceMonth)));
    }
    const { statements, moves, newStatements } = correction.value;
    // The days may already be these and a statement still have old dates: it was paid then, and the payment was undone.
    if (card.closingDay !== closingDay || card.dueDay !== dueDay || statements.length > 0 || moves.length > 0) {
      await dep.cardDays.correct(tx, { cardId, days, statements, moves, newStatements: newStatements.map((f) => ({ id: dep.ids(), cardId, ...f })) });
      await dep.operation.recordEvent(tx, 'update', 'card', cardId);
    }
    const dueAt = (month: string): string | undefined => {
      const stored = snapshot.statements.find((f) => f.cardId === cardId && f.referenceMonth === month);
      return (newStatements.find((f) => f.referenceMonth === month) ?? statements.find((f) => f.id === stored?.id) ?? stored)?.dueAt;
    };
    const late = [...new Set(moves.map((m) => m.referenceMonth))].sort().filter((month) => (dueAt(month) ?? today) < today);
    return { status: 200, body: { id: cardId, moved: new Set(moves.map((m) => m.transactionId)).size, late: late.map(monthInWords) } };
  }, { write: true });
}
