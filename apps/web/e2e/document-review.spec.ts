import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00000-0000-4000-8000-0000000000d1';
const ACCOUNT = 'e2e00000-0000-4000-8000-0000000d1c01';
const DOCUMENT = 'e2e00000-0000-4000-8000-0000000d1d01';
const BATCH = 'e2e00000-0000-4000-8000-0000000d1e01';
const FILE = resolve(import.meta.dirname, '../test/fixtures/synthetic/statement-without-password.pdf');

test.use({ viewport: { width: 390, height: 844 } });

test.beforeAll(async () => {
  const sha256 = createHash('sha256').update(readFileSync(FILE)).digest('hex');
  const sql = db();
  await sql`insert into auth.users (id, email) values (${USER}, 'revisao@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${USER}, 'Conta corrente', 'checking')`;
  await sql`insert into app.consents (user_id, terms_version) values (${USER}, 'v1')`;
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
  await expect(page.getByRole('button', { name: 'Anotar 2 lançamentos' })).toBeEnabled();

  await page.getByRole('button', { name: 'Descartar todos' }).click();
  await expect(page.getByText('Nenhum lançamento foi anotado.')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.screenshot({ path: 'test-results/document-review.png' });
  await page.getByRole('button', { name: 'Anotar 2 lançamentos' }).click();
  await expect(page.getByText('2 lançamento(s) anotado(s) e 0 descartado(s).')).toBeVisible();
  await expect(page.getByLabel('Mensagem')).toBeEnabled();

  const sql = db();
  const stored = await sql`select amount_cents::int as v from app.transactions where user_id = ${USER} order by 1`;
  await sql.end();
  expect(stored.map((t) => t['v'])).toEqual([5000, 7000]);
});
