import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';
import { TERMS_VERSION } from '../src/server/use-cases/ai/usage-control';

const USER = 'e2e00000-0000-4000-8000-0000000000d1';
const ACCOUNT = 'e2e00000-0000-4000-8000-0000000d1c01';
const DOCUMENT = 'e2e00000-0000-4000-8000-0000000d1d01';
const BATCH = 'e2e00000-0000-4000-8000-0000000d1e01';
const FILE = resolve(import.meta.dirname, '../test/fixtures/synthetic/statement-without-password.pdf');

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

test.beforeAll(async () => {
  const sha256 = createHash('sha256').update(readFileSync(FILE)).digest('hex');
  const sql = db();
  await sql`insert into auth.users (id, email) values (${USER}, 'revisao@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${USER}, 'Conta corrente', 'checking')`;
  await sql`insert into app.consents (user_id, terms_version) values (${USER}, ${TERMS_VERSION})`;
  await sql`insert into app.documents (id, user_id, path, mime, bytes, sha256, status, delete_at)
    values (${DOCUMENT}, ${USER}, ${`${USER}/${DOCUMENT}`}, 'application/pdf', 10, ${sha256}, 'processed', now() + interval '7 days')`;
  await sql`insert into app.batches (id, user_id, document_id, source) values (${BATCH}, ${USER}, ${DOCUMENT}, 'pdf')`;
  for (const [description, amount] of [['Mercado', 5000], ['Posto', 7000]] as const) {
    const data = {
      type: 'expense', amount, totalAmount: amount, description, date: '2027-01-04', paymentMethodId: null, paymentMethodType: null, destinationId: null,
      installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'pdf',
      kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
    };
    await sql`insert into app.proposals (user_id, batch_id, data, missing_fields) values (${USER}, ${BATCH}, ${sql.json(data)}, ${['paymentMethod']})`;
  }
  await sql.end();
});

test('a file sent before opens its review; discarding everything can be undone', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/chat');
  await page.getByRole('button', { name: 'Enviar foto, PDF ou planilha' }).click();
  await page.getByLabel('Escolha uma foto, um PDF ou uma planilha').setInputFiles(FILE);
  await page.getByRole('button', { name: 'Conta corrente' }).click();
  await expect(page).toHaveURL(`/documents/${BATCH}`);
  await expect(page.getByRole('button', { name: 'Anotar 2 lançamentos' })).toBeEnabled();

  await page.getByRole('button', { name: 'Descartar todos' }).click();
  await expect(page.getByText('Nenhum lançamento foi anotado.')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.getByRole('button', { name: 'Anotar 2 lançamentos' }).click();
  await expect(page.getByText('2 lançamentos anotados.')).toBeVisible();
  await page.getByRole('link', { name: 'Voltar para a Conversa' }).last().click();
  await expect(page.getByLabel('Mensagem')).toBeEnabled();

  const sql = db();
  const stored = await sql`select amount_cents::int as v from app.transactions where user_id = ${USER} order by 1`;
  await sql.end();
  expect(stored.map((t) => t['v'])).toEqual([5000, 7000]);
});

/** The 44 lines of docs/redesign/screens/08-document-review.png: R$ 4.338,20 checked, a bakery line twice and a total of R$ 4.385,20. */
const FIRST_LINES = [['Supermercado', 28760, 18], ['Posto de combustível', 15000, 20], ['Padaria', 1850, 22], ['Padaria', 1850, 22], ['Farmácia', 4190, 23]] as const;
const OTHERS = Array.from({ length: 39 }, (_, i) => [`Loja ${i + 1}`, i === 0 ? 384020 - 38 * 9000 : 9000, 24] as const);

test('what does not match the total stays as a pending discrepancy in Gastos until the user solves it', async ({ page, context }) => {
  const sql = db();
  const { user, card } = await seedBrief(sql, 'e2e00074');
  const [document, batch] = ['e2e00074-0000-4000-8000-0000000000d1', 'e2e00074-0000-4000-8000-0000000000e1'];
  await sql`insert into app.documents (id, user_id, path, mime, bytes, sha256, status, delete_at)
    values (${document}, ${user}, ${`${user}/${document}`}, 'application/pdf', 10, ${'a'.repeat(64)}, 'processed', now() + interval '7 days')`;
  await sql`insert into app.batches (id, user_id, document_id, source, document_total_cents, carried_cents) values (${batch}, ${user}, ${document}, 'pdf', 438520, 0)`;
  for (const [i, [description, amount, day]] of [...FIRST_LINES, ...OTHERS].entries()) {
    const data = {
      type: 'expense', amount, totalAmount: amount, description, date: `2026-12-${day}`, paymentMethodId: card, paymentMethodType: 'card', destinationId: null,
      installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'pdf',
      kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: '2026-12',
    };
    await sql`insert into app.proposals (user_id, batch_id, data, missing_fields, created_at) values (${user}, ${batch}, ${sql.json(data)}, ${[]}, now() + ${i} * interval '1 millisecond')`;
  }

  await signInAsNewUser(context, user);
  await page.goto(`${BRIEF_URL}/documents/${batch}`);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Li 44 linhas da fatura de dezembro');
  await expect(page.getByText('Pendência de R$ 47,00.')).toBeVisible();
  await expect(page.getByText('R$ 4.338,20')).toBeVisible();
  await page.screenshot({ path: 'test-results/document-review.png', fullPage: true });

  await page.getByRole('button', { name: 'De outra pessoa: Farmácia' }).click();
  await page.getByLabel('De quem é?').fill('Bia');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('inclui R$ 41,90 de outras pessoas')).toBeVisible();
  await page.screenshot({ path: 'test-results/document-review-third-party.png' });
  await page.getByRole('button', { name: 'Anotar 43 e deixar uma pendência de R$ 47' }).click();
  await expect(page.getByRole('status')).toContainText('43 lançamentos anotados e 1 linha fora. Ficou uma pendência de R$ 47,00');
  await page.getByRole('link', { name: 'Ver em Gastos' }).click();
  const pending = page.getByRole('region', { name: 'Pendências' });
  await expect(pending).toContainText('Pendência de R$ 47,00 na fatura de dezembro (Cartão principal)');
  await page.screenshot({ path: 'test-results/spending-discrepancy.png' });
  await pending.getByRole('button', { name: 'Já resolvi' }).click();
  await expect(pending).toContainText('Pendência de R$ 47,00 resolvida.');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(pending).toHaveCount(0);

  const owed = await sql`select c.nickname from app.receivables r join app.counterparts c on c.id = r.counterpart_id where r.user_id = ${user} and c.nickname = 'Bia'`;
  expect(owed).toHaveLength(1);
  const stored = await sql`select amount_cents::int as v, status from app.discrepancies where user_id = ${user}`;
  await sql.end();
  expect(stored).toEqual([expect.objectContaining({ v: 4700, status: 'resolved' })]);
});
