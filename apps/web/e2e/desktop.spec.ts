import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { BRIEF_URL, seedBrief } from './brief-seed';
import { db, signInAsNewUser } from './support';
import { TERMS_VERSION } from '../src/server/use-cases/ai/usage-control';

const CONVERSATION = 'e2e00080-0000-4000-8000-0000000d0001';
const GROCERIES = 'e2e00080-0000-4000-8000-0000000e0001';
let brief: Awaited<ReturnType<typeof seedBrief>>;

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
test.beforeAll(async () => {
  const sql = db();
  brief = await seedBrief(sql, 'e2e00080');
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

test('on a computer, the projection has the 12 months side by side', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  await page.goto(`${BRIEF_URL}/outlook`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('O dinheiro acaba em fevereiro');
  await expect(page.getByRole('columnheader')).toHaveCount(13);
  await expect(page.getByRole('row', { name: /^Saldo no fim/ })).toContainText('815−889,75');
  await page.screenshot({ path: 'test-results/outlook-desktop.png' });
  await page.getByRole('button', { name: /^Fevereiro/ }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Fevereiro: saem R$ 10.192,75');
  await expect(page.getByRole('heading', { level: 2 })).toBeInViewport();
  await page.setViewportSize({ width: 1024, height: 768 });
  expect(await overflow(page)).toBe(0);
  await page.screenshot({ path: 'test-results/outlook-1024.png', fullPage: true });
});

test('on a computer, the Conversa opens beside any screen and follows to the next one', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  await page.goto(`${BRIEF_URL}/outlook`);
  const conversation = page.getByRole('complementary', { name: 'Conversa' });
  await expect(conversation).toBeHidden();
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.getByRole('button', { name: 'Abrir conversa' }).click();
  await expect(conversation.getByLabel('Mensagem')).toBeInViewport({ ratio: 1 });
  expect(await overflow(page)).toBe(0);
  await page.screenshot({ path: 'test-results/outlook-with-chat.png' });
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Contas' }).click();
  await expect(page).toHaveURL(/\/accounts$/);
  await expect(conversation.getByLabel('Mensagem')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar conversa' }).click();
  await expect(conversation).toBeHidden();
});

test('a phone that never gets wide has a single message field, in the Conversa', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await signInAsNewUser(context, brief.user);
  const page = await context.newPage();
  await page.goto(`${BRIEF_URL}/now`);
  await expect(page.getByRole('button', { name: 'Lançar gasto' })).toBeVisible();
  await expect(page.locator('#message')).toHaveCount(0);
  await context.close();
});

test('a phone on a wide screen gets a link to the Conversa in its place', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 }, extraHTTPHeaders: { 'sec-ch-ua-mobile': '?1' } });
  await signInAsNewUser(context, brief.user);
  const page = await context.newPage();
  await page.goto(`${BRIEF_URL}/now`);
  await expect(page.getByRole('link', { name: 'Abrir a conversa' })).toHaveAttribute('href', '/chat');
  await context.close();
});

test('on a computer, confirming in the Conversa beside Agora updates how much still fits', async ({ page, context }) => {
  await signInAsNewUser(context, brief.user);
  await page.goto(`${BRIEF_URL}/now`);
  const headline = page.getByRole('heading', { level: 2 }).first();
  await expect(headline).toHaveText('Ainda cabem R$ 323 nesta fatura');
  await expect(page.getByText('Entra em fevereiro')).toBeVisible();
  const conversation = page.getByRole('complementary', { name: 'Conversa' });
  await expect(conversation.getByText('Depois disso, cabem R$ 238,10')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.screenshot({ path: 'test-results/now-desktop.png' });
  await page.setViewportSize({ width: 1024, height: 768 });
  expect(await overflow(page)).toBe(0);
  await expect(conversation.getByLabel('Mensagem')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'test-results/now-1024.png' });
  await conversation.getByRole('button', { name: 'Está certo' }).click();
  await expect(headline).toHaveText('Ainda cabem R$ 238,10 nesta fatura');

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Lançar gasto' }).click();
  const sheet = page.getByRole('dialog', { name: 'Lançar gasto' });
  await sheet.getByLabel('Valor').fill('730');
  await sheet.getByLabel('O que foi').fill('Loja');
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(sheet.getByText(/^Salvei/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Fechar' }).click();
  await expect(headline).toHaveText('Passou R$ 491,90 do teto desta fatura');
  expect(await overflow(page)).toBe(0);
  await page.screenshot({ path: 'test-results/now-above-desktop.png' });

  // Narrow, the Conversa has its tab again. What was being typed waits for the wide screen.
  await conversation.getByLabel('Mensagem').fill('padaria');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel('Mensagem')).toBeHidden();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(conversation.getByLabel('Mensagem')).toHaveValue('padaria');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Conversa', exact: true }).click();
  await expect(page.getByLabel('Mensagem')).toBeVisible();
});
