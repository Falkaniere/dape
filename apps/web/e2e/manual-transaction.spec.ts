import { expect, test } from '@playwright/test';
import { db, signInAsNewUser } from './support';

const USER = 'e2e00000-0000-4000-8000-000000000033';

test('registers a card, posts a TV in 10 installments, sees the installments on the right statements, undoes it, and a double click does not duplicate', async ({ page, context }) => {
  await signInAsNewUser(context, USER);
  await page.goto('/accounts');
  await expect(page.getByRole('heading', { name: 'Cadastrar e lançar' })).toBeVisible();

  await page.getByText('Nova conta do banco ou cartão').click();
  const newAccount = page.getByRole('form', { name: 'Nova conta', exact: true });
  await newAccount.getByLabel('Nome da conta').fill('Conta Itaú');
  await newAccount.getByRole('button', { name: 'Salvar conta', exact: true }).click();
  await expect(newAccount.getByRole('status')).toHaveText('Salvo.');

  const newCard = page.getByRole('form', { name: 'Novo cartão' });
  await expect(newCard.getByLabel('Paga pela conta').locator('option')).toHaveCount(1);
  await newCard.getByLabel('Nome do cartão').fill('Itaú Visa');
  await newCard.getByLabel('Dia que a fatura fecha').fill('3');
  await newCard.getByLabel('Dia que a fatura vence').fill('10');
  await newCard.getByRole('button', { name: 'Salvar cartão' }).click();
  await expect(newCard.getByRole('status')).toHaveText('Salvo.');

  await page.getByText('Novo gasto ou entrada').click();
  const post = page.getByRole('region', { name: 'Lançar um gasto ou uma entrada' });
  await expect(post.getByLabel('Conta ou cartão').locator('option')).toHaveCount(3);
  await post.getByLabel('Valor').fill('1.800');
  await post.getByLabel('O que foi').fill('TV');
  await post.getByLabel('Conta ou cartão').selectOption({ label: 'Itaú Visa' });
  await post.getByText('Mais detalhes: data e parcelas').click();
  await post.getByLabel('Parcelas (opcional)').fill('10x');
  await post.getByRole('button', { name: 'Salvar' }).click();
  await expect(post.getByRole('status')).toContainText('Salvei: R$ 1.800,00 em 10x · TV · hoje · Itaú Visa');
  await expect(post.getByText('Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.')).toBeVisible();

  // 10 installments on the right statements (purchase on 05/01/2027, closes on the 3rd → 1st statement in February)
  const sql = db();
  const statements = await sql`
    select f.reference_month::text as c, p.amount_cents::int as v
      from app.installments p join app.statements f on f.id = p.statement_id
     where p.user_id = ${USER} order by p.number`;
  expect(statements.map((r) => r['c'])).toEqual(['2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01', '2027-06-01', '2027-07-01', '2027-08-01', '2027-09-01', '2027-10-01', '2027-11-01']);
  expect(statements.every((r) => r['v'] === 18000)).toBe(true);
  const installments = page.getByRole('region', { name: 'A partir de dezembro, você paga R$ 180 a menos por mês' });
  await expect(installments).toContainText('0 de 10 já cobradas Faltam 10, acaba em novembro');

  // Undo: the installments disappear from the screen
  await post.getByRole('button', { name: 'Desfazer' }).click();
  await expect(post.getByText(/Desfeito\./)).toBeVisible();
  await expect(installments).toHaveCount(0);
  const [{ n }] = (await sql`select count(*)::int as n from app.transactions where user_id = ${USER} and undone_at is null`) as unknown as [{ n: number }];
  expect(n).toBe(0);

  // Double click on "Salvar" creates only 1 transaction
  await post.getByLabel('Valor').fill('12,50');
  await post.getByLabel('O que foi').fill('Padaria');
  await post.getByLabel('Conta ou cartão').selectOption({ label: 'Conta Itaú' });
  await post.getByLabel('Parcelas (opcional)').fill('');
  await post.getByRole('button', { name: 'Salvar' }).dblclick();
  await expect(post.getByRole('status')).toContainText('Salvei: R$ 12,50 · Padaria');
  const padarias = await sql`select 1 from app.transactions where user_id = ${USER} and description = 'Padaria'`;
  expect(padarias).toHaveLength(1);
  await sql.end();
});
