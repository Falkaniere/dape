import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { CardDaysChange } from '@/server/ports/card-days-repository';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { handleCorrectCardDays } from '@/server/use-cases/registry/correct-card-days';
import type { CardDaysDependencies } from '@/server/use-cases/registry/correct-card-days';

const CARD = 'a0000000-0000-4000-8000-000000000001';
const d = civilDate;

function build({ archived = false, paidOn = null as string | null, paid = 'jan', cardDays = [25, 5], today = '2027-01-13', printed = false } = {}) {
  const changes: CardDaysChange[] = [];
  const events: string[] = [];
  const snapshot = {
    cards: [{ id: CARD, name: 'Nubank', closingDay: cardDays[0], dueDay: cardDays[1], paymentAccountId: 'a', archived }],
    statements: [{ id: 'jan', cardId: CARD, referenceMonth: '2027-01', closesAt: d('2026-12-25'), dueAt: d('2027-01-05'), reportedTotal: null }, { id: 'feb', cardId: CARD, referenceMonth: '2027-02', closesAt: d('2027-01-25'), dueAt: d('2027-02-05'), reportedTotal: null }],
    transactions: [
      { id: 'p', type: 'expense', cardId: CARD, date: d('2027-01-08'), totalAmount: cents(100), nInstallments: 1, source: 'manual' },
      ...(paidOn === null ? [] : [{ id: 'f', type: 'statement_payment', statementId: paid, cardId: null, date: d(paidOn), totalAmount: cents(1) }]),
    ],
    installments: [{ transactionId: 'p', number: 1, total: 1, amount: cents(100), referenceMonth: '2027-02' }],
  };
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: CARD, role: 'authenticated' }; } },
    operation: { recordEvent: async (_t: Tx, a: string, e: string) => void events.push(`${a} ${e}`) },
    snapshot: { load: async () => ({ snapshot }) }, cardDays: { printedOn: async () => new Set(printed ? ['p'] : []), correct: async (_t: Tx, c: CardDaysChange) => void changes.push(c) },
    clock: { today: () => d(today) }, ids: () => 'new',
  } as unknown as CardDaysDependencies;
  const send = (body: object = {}, authorization = 'Bearer bom') => handleCorrectCardDays(dep, { body: { card_id: CARD, closing_day: 10, due_day: 20, ...body }, credentials: { authorization, cookies: {} } });
  return { send, changes, events };
}

describe('handleCorrectCardDays', () => {
  it('stores the new days, the dates and where each purchase goes', async () => {
    const m = build();
    expect(await m.send()).toEqual({ status: 200, body: { id: CARD, moved: 1, late: [] } });
    expect(m.changes).toMatchObject([{ cardId: CARD, days: { closingDay: 10, dueDay: 20 }, statements: [{ id: 'jan' }, { id: 'feb' }], moves: [{ transactionId: 'p', referenceMonth: '2027-01' }], newStatements: [] }]);
    expect(m.events).toEqual(['update card']);
  });
  it('the same days change nothing', async () => {
    const m = build();
    expect((await m.send({ closing_day: 25, due_day: 5 })).body).toEqual({ id: CARD, moved: 0, late: [] });
    expect([m.changes, m.events]).toEqual([[], []]);
  });
  it('is refused, with the reason, when the open statement would be one already paid', async () => {
    const m = build({ paidOn: '2027-01-05' });
    const r = await m.send({ closing_day: 25, due_day: 28 });
    expect(r).toMatchObject({ status: 409, body: { error: { message: expect.stringContaining('janeiro de 2027, que já está paga') as string } } });
    expect(m.changes).toEqual([]);
  });
  it('says which payment to undo when it is in the way', async () => {
    const m = build({ paidOn: '2027-01-12', paid: 'feb' });
    const r = await m.send();
    expect(r).toMatchObject({ status: 409, body: { error: { message: expect.stringContaining('fatura de fevereiro de 2027 tem um pagamento anotado') as string } } });
    expect(m.changes).toEqual([]);
  });
  it('names the statement that is already due with what moved to it', async () => {
    expect((await build({ today: '2027-01-23' }).send()).body).toEqual({ id: CARD, moved: 1, late: ['janeiro de 2027'] });
  });
  it('a purchase from a photo of a statement stays', async () => {
    expect((await build({ printed: true }).send()).body).toEqual({ id: CARD, moved: 0, late: [] });
  });
  it('stores what is still to correct, even when the days are already the ones sent', async () => {
    const m = build({ cardDays: [10, 20] });
    expect((await m.send()).status).toBe(200);
    expect(m.changes).toMatchObject([{ statements: [{ id: 'jan' }, { id: 'feb' }] }]);
  });
  it('refuses wrong days, an owner in the body, an unknown or archived card and who has no session', async () => {
    expect((await build().send({ closing_day: 32 })).status).toBe(422);
    expect((await build().send({ user_id: CARD })).status).toBe(422);
    expect((await build().send({ card_id: CARD.replace('1', '2') })).status).toBe(404);
    expect((await build({ archived: true }).send()).status).toBe(404);
    expect((await build().send({}, 'Bearer x')).status).toBe(401);
  });
});
