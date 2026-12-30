import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';
import { TERMS_VERSION } from '../src/server/use-cases/ai/usage-control';

const USER = 'e2e00000-0000-4000-8000-0000000000c1';
const ACCOUNT = 'e2e00000-0000-4000-8000-0000000c1c01';
const CONVERSATION = 'e2e00000-0000-4000-8000-0000000c1d01';
const MESSAGE = 'e2e00000-0000-4000-8000-0000000c1e01';

test.use({ viewport: { width: 390, height: 844 } });

test.beforeAll(async () => {
  const sql = db();
  await sql`insert into auth.users (id, email) values (${USER}, 'correcao@test.dev') on conflict do nothing`;
  await sql`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${USER}, 'Conta corrente', 'checking')`;
  await sql`insert into app.consents (user_id, terms_version) values (${USER}, ${TERMS_VERSION})`;
  await sql`insert into app.conversations (id, user_id) values (${CONVERSATION}, ${USER})`;
  const older = Array.from({ length: 30 }, (_, i) => ({
    user_id: USER, conversation_id: CONVERSATION, role: i % 2 ? 'assistant' : 'user', text: `Mensagem ${i + 1}`, created_at: new Date(Date.UTC(2027, 0, 4, 12, i)),
  }));
  await sql`insert into app.messages ${sql(older)}`;
  await sql`insert into app.messages (id, user_id, conversation_id, role, text, created_at) values (${MESSAGE}, ${USER}, ${CONVERSATION}, 'user', 'mercado 84,90', '2027-01-05T12:00:00Z')`;
  const data = {
    type: 'expense', amount: 8490, totalAmount: 8490, description: 'Mercado', date: '2027-01-05', paymentMethodId: ACCOUNT, paymentMethodType: 'account', destinationId: null,
    installments: 1, interestPpm: null, category: 'mercado', reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'chat',
    kind: 'transaction', transactionProposalId: null, documentInstallment: null,
  };
  await sql`insert into app.proposals (user_id, message_id, data) values (${USER}, ${MESSAGE}, ${sql.json(data)})`;
  await sql.end();
});

test('the chat opens at the latest message, and "Corrigir" replaces the proposal without leaving it', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/money');
  await page.getByRole('link', { name: 'Conversa' }).click();
  const card = page.getByRole('article', { name: 'Proposta: Mercado' });
  await expect(card.getByRole('button', { name: 'Está certo' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Mensagem 1', { exact: true })).not.toBeInViewport();

  await card.getByRole('button', { name: 'Corrigir' }).click();
  await expect(card.getByLabel('O que foi')).toHaveValue('Mercado');
  await card.getByLabel('Valor').fill('94,90');

  await context.setOffline(true);
  await card.getByRole('button', { name: 'Salvar' }).click();
  await expect(card.getByRole('alert')).toContainText('Sem conexão');
  await context.setOffline(false);
  await card.getByRole('button', { name: 'Salvar' }).click();
  await expect(card.getByText('Anotado.')).toBeVisible();
  await expect(card).toContainText('R$ 94,90');

  await page.reload();
  await expect(card).toContainText('Você corrigiu ou descartou essa proposta.');
  const sql = db();
  const stored = await sql`select amount_cents::int as v, category from app.transactions where user_id = ${USER}`;
  await sql.end();
  expect(stored.map((t) => [t['v'], t['category']])).toEqual([[9490, 'mercado']]);
});

test('Settings downloads the data', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/settings');
  for (const name of ['Baixar tudo (JSON)', 'Baixar lançamentos (CSV)']) {
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name }).click();
    expect(await (await download).failure()).toBeNull();
  }
});

test('Settings withdraws the AI acceptance and the conversation asks for it again', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Retirar o aceite' }).click();
  await expect(page.getByText('Aceite retirado.')).toBeVisible();
  await page.screenshot({ path: 'test-results/settings-ai-withdrawn.png', fullPage: true });
  await page.getByRole('link', { name: 'Ler e aceitar na Conversa' }).click();
  await expect(page.getByRole('heading', { name: 'Antes de conversar' })).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: 'Retirar o aceite' })).toHaveCount(0);
});
