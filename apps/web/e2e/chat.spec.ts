import { expect, test } from '@playwright/test';
import { purchaseText } from '../src/components/chat/purchase-wording';
import { tvSimulation } from '../test/fixtures/purchase-simulation';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';
import { TERMS_VERSION } from '../src/server/use-cases/ai/usage-control';

const CONVERSATION = 'e2e00073-0000-4000-8000-0000000d0001';
const GROCERIES = 'e2e00073-0000-4000-8000-0000000e0001';
const QUESTION = 'e2e00073-0000-4000-8000-0000000e0002';
const ANSWER = 'e2e00073-0000-4000-8000-0000000e0003';
let brief: Awaited<ReturnType<typeof seedBrief>>;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  brief = await seedBrief(sql, 'e2e00073');
  await sql`insert into app.category_ceilings (user_id, category, amount_cents) values (${brief.user}, 'mercado', 110000)`;
  await sql`insert into app.consents (user_id, terms_version) values (${brief.user}, ${TERMS_VERSION})`;
  await sql`insert into app.conversations (id, user_id) values (${CONVERSATION}, ${brief.user})`;
  await sql`insert into app.messages (id, user_id, conversation_id, role, text, created_at) values (${GROCERIES}, ${brief.user}, ${CONVERSATION}, 'user', 'mercado 84,90', '2027-01-13T12:00:00Z')`;
  const data = {
    type: 'expense', amount: 8490, totalAmount: 8490, description: 'Mercado', date: '2027-01-13', paymentMethodId: brief.card, paymentMethodType: 'card', destinationId: null,
    installments: 1, interestPpm: null, category: 'mercado', reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'chat',
    kind: 'transaction', transactionProposalId: null, documentInstallment: null,
  };
  await sql`insert into app.proposals (user_id, message_id, data) values (${brief.user}, ${GROCERIES}, ${sql.json(data)})`;
  await sql.end();
});

test('an expense shows its statement and what fits afterwards, and a purchase is compared', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  await page.goto(`${BRIEF_URL}/chat`);
  const header = page.locator('main header');
  await expect(header).toContainText('Ainda cabem R$ 323');
  const card = page.getByRole('article', { name: 'Proposta: Mercado' });
  await expect(card).toContainText('Entra na que vence em 5 de fevereiro');
  await expect(card).toContainText('Anotando, ainda cabem R$ 238,10');
  await expect(card).toContainText('Mercado fica R$ 164,90 acima do teto.');
  expect((await card.getByRole('combobox', { name: 'Categoria' }).boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.screenshot({ path: 'test-results/chat-transaction.png' });
  await card.getByRole('button', { name: 'Anotar' }).click();
  await expect(card.getByText('Anotado.')).toBeVisible();
  await page.screenshot({ path: 'test-results/chat-recorded.png' });
  await expect(header).toContainText('Ainda cabem R$ 238,10');

  // The AI is not called: the route answers what the orchestrator would, with the numbers of the core.
  const simulation = tvSimulation();
  await page.route('**/api/chat', async (route) => {
    const sql = db();
    await sql`insert into app.messages (id, user_id, conversation_id, role, text, created_at) values
      (${QUESTION}, ${brief.user}, ${CONVERSATION}, 'user', 'dá para comprar uma TV de 1.800?', '2027-01-13T12:01:00Z'),
      (${ANSWER}, ${brief.user}, ${CONVERSATION}, 'assistant', ${purchaseText(simulation)}, '2027-01-13T12:01:01Z')`;
    await sql.end();
    const body = { type: 'response', text: purchaseText(simulation), proposalIds: [], userMessageId: QUESTION, messageId: ANSWER, simulations: [simulation] };
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: `${JSON.stringify(body)}\n` });
  });
  await page.getByLabel('Mensagem').fill('dá para comprar uma TV de 1.800?');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(page.getByRole('row').nth(2)).toContainText('abril e maio, −R$ 1.858');
  await expect(page.getByRole('button', { name: 'Simular em 5x' })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.screenshot({ path: 'test-results/chat-purchase.png' });

  // The table is not stored; the text that says the same is.
  await page.reload();
  await expect(page.getByText('10x de R$ 180, agora: pior mês abril e maio, −R$ 1.858.')).toBeVisible();
});
