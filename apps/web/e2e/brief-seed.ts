import type { Sql } from 'postgres';

/** Server whose clock is the brief's day (docs/redesign/brief.md): 13/01/2027. */
export const BRIEF_URL = 'http://localhost:3101';

const cents = (reais: number) => Math.round(reais * 100);
const monthAfter = (first: number, i: number) => `${2027 + Math.floor((first - 1 + i) / 12)}-${String(((first - 1 + i) % 12) + 1).padStart(2, '0')}-01`;

/**
 * The brief's example in the database: ceiling of R$ 4.203, statement at R$ 3.880, and 3 closed statements at R$ 110,25
 * per day, which take the pace to R$ 5.092,75. `prefix` is 8 hex digits, different per spec.
 */
export async function seedBrief(sql: Sql, prefix: string): Promise<{ user: string; card: string; account: string }> {
  const id = (n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const [user, account, reserve, card] = [id(1), id(2), id(3), id(4)] as [string, string, string, string];
  await sql`insert into auth.users (id, email) values (${user}, ${`${prefix}@test.dev`}) on conflict do nothing`;
  await sql`insert into app.accounts ${sql([
    { id: account, user_id: user, name: 'Conta corrente', type: 'checking', enters_cash: true }, { id: reserve, user_id: user, name: 'Reserva', type: 'reserve', enters_cash: false },
  ])}`;
  await sql`insert into app.reported_balances ${sql([
    { user_id: user, account_id: account, date: '2027-01-13', amount_cents: cents(1245) }, { user_id: user, account_id: reserve, date: '2027-01-13', amount_cents: cents(3000) },
  ])}`;
  await sql`insert into app.cards ${sql([{ id: card, user_id: user, name: 'Cartão principal', closing_day: 25, due_day: 5, payment_account_id: account }])}`;
  await sql`insert into app.incomes ${sql([{ user_id: user, type: 'fixed', amount_cents: cents(8488), day: 5, start_date: '2026-01-01', account_id: account }])}`;

  const bills = [['Aluguel', 2600, 5], ['Escola', 1450, 8], ['Impostos', 620, 10], ['Luz', 245, 15], ['Internet', 185, 20]] as const;
  await sql`insert into app.bills ${sql(bills.map(([description, amount, due_day], i) => ({
    id: id(100 + i), user_id: user, description, amount_cents: cents(amount), recurrence: 'monthly', due_day, start_date: '2026-01-01',
  })))}`;
  for (const [i, [description, amount, day]] of bills.slice(0, 3).entries()) {
    await sql`insert into app.transactions ${sql([{
      user_id: user, type: 'expense', description, amount_cents: cents(amount), total_amount_cents: cents(amount), date: `2027-01-${String(day).padStart(2, '0')}`,
      account_id: account, bill_id: id(100 + i), reference_month: '2027-01-01',
    }])}`;
  }

  const purchase = async (n: number, p: { description: string; amount: number; date: string; month: number; count?: number; category?: string; source?: string }) => {
    const count = p.count ?? 1;
    const total = cents(p.amount) * count;
    await sql.begin(async (tx) => {
      await tx`insert into app.transactions ${tx([{
        id: id(n), user_id: user, type: 'expense', description: p.description, amount_cents: total, total_amount_cents: total, date: p.date,
        card_id: card, installments: count, category: p.category ?? null, source: p.source ?? 'manual',
      }])}`;
      await tx`insert into app.installments ${tx(Array.from({ length: count }, (_, i) => ({
        user_id: user, transaction_id: id(n), number: i + 1, total: count, amount_cents: cents(p.amount), reference_month: monthAfter(p.month, i),
      })))}`;
    });
  };

  const cycles = [['2026-11-01', '2026-10-25', '2026-11-05', 3307.5, '2026-10-10'], ['2026-12-01', '2026-11-25', '2026-12-07', 3417.75, '2026-11-10'], ['2027-01-01', '2026-12-25', '2027-01-05', 3307.5, '2026-12-10']] as const;
  for (const [i, [reference_month, closes_at, due_at, amount, date]] of cycles.entries()) {
    await sql`insert into app.statements ${sql([{ id: id(200 + i), user_id: user, card_id: card, reference_month, closes_at, due_at }])}`;
    await sql.begin(async (tx) => {
      await tx`insert into app.transactions ${tx([{ id: id(210 + i), user_id: user, type: 'expense', description: 'Fatura lida', amount_cents: cents(amount), total_amount_cents: cents(amount), date, card_id: card, source: 'pdf' }])}`;
      await tx`insert into app.installments ${tx([{ user_id: user, transaction_id: id(210 + i), number: 1, total: 1, amount_cents: cents(amount), reference_month }])}`;
    });
    await sql`insert into app.transactions ${sql([{ user_id: user, type: 'statement_payment', amount_cents: cents(amount), total_amount_cents: cents(amount), date: due_at, account_id: account, statement_id: id(200 + i) }])}`;
  }

  await purchase(300, { description: 'Geladeira', amount: 412, count: 4, date: '2026-06-01', month: 2 });
  await purchase(301, { description: 'Notebook', amount: 436, count: 4, date: '2026-06-01', month: 2 });
  await purchase(302, { description: 'Curso', amount: 280, count: 7, date: '2026-06-01', month: 2 });
  await purchase(310, { description: 'Supermercado', amount: 1180, date: '2027-01-04', month: 2, category: 'mercado' });
  await purchase(311, { description: 'Restaurante', amount: 512, date: '2027-01-08', month: 2, category: 'restaurantes' });
  await purchase(312, { description: 'Posto de combustível', amount: 290, date: '2027-01-09', month: 2, category: 'transporte' });
  await purchase(313, { description: 'Farmácia', amount: 190, date: '2027-01-10', month: 2, category: 'saude' });
  await purchase(314, { description: 'Presente', amount: 340, date: '2027-01-11', month: 2, category: 'outros' });
  await purchase(315, { description: 'Loja de eletrônicos', amount: 240, date: '2027-01-06', month: 2 });
  await sql`insert into app.counterparts ${sql([{ id: id(400), user_id: user, nickname: 'Irmão' }])}`;
  await sql`insert into app.receivables ${sql([{ user_id: user, counterpart_id: id(400), transaction_id: id(315), amount_cents: cents(240) }])}`;
  return { user, card, account };
}
