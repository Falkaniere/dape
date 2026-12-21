import { expect, test } from '@playwright/test';
import { bank, loginHowNewUser } from './support';

const User = 'e2e00000-0000-4000-8000-000000000033';

test('registers a card, books a TV in 10x, sees the installments on the right invoices, undoes it and a double click does not duplicate', async ({ page, context }) => {
  await loginHowNewUser(context, User);
  await page.goto('/accounts');
  await expect(page.getByRole('heading', { name: 'Contas', exact: true })).toBeVisible();

  await page.getByText('Cadastrar conta, cartão ou conta a pagar').click();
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

  const post = page.getByRole('region', { name: 'Lançar um gasto ou uma entrada' });
  await expect(post.getByLabel('Conta ou cartão').locator('option')).toHaveCount(3);
  await post.getByLabel('Valor').fill('1.800');
  await post.getByLabel('O que foi').fill('TV');
  await post.getByLabel('Conta ou cartão').selectOption({ label: 'Itaú Visa' });
  await post.getByLabel('Parcelas (opcional)').fill('10x');
  await post.getByRole('button', { name: 'Salvar' }).click();
  await expect(post.getByRole('status')).toContainText('Salvei: R$ 1.800,00 em 10x · TV · hoje · Itaú Visa');
  await expect(post.getByText('Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.')).toBeVisible();

  // 10 installments on the right invoices (purchase on 2027-01-05, closes on the 3rd → 1st invoice in February)
  const sql = bank();
  const invoices = await sql`
    select f.period::text as c, p.value_cents::int as v
      from app.installments p join app.invoices f on f.id = p.invoice_id
     where p.user_id = ${User} order by p.number`;
  expect(invoices.map((r) => r['c'])).toEqual(['2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01', '2027-06-01', '2027-07-01', '2027-08-01', '2027-09-01', '2027-10-01', '2027-11-01']);
  expect(invoices.every((r) => r['v'] === 18000)).toBe(true);
  await expect(page.getByRole('region', { name: 'Parcelas' })).toContainText('TV · acaba em novembro de 2027');

  // Undo: the installments disappear from the screen
  await post.getByRole('button', { name: 'Desfazer' }).click();
  await expect(post.getByText(/Desfeito\./)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Parcelas' })).toHaveCount(0);
  const [{ n }] = (await sql`select count(*)::int as n from app.entries where user_id = ${User} and undone_at is null`) as unknown as [{ n: number }];
  expect(n).toBe(0);

  // Double click on "Salvar" creates only 1 entry
  await post.getByLabel('Valor').fill('12,50');
  await post.getByLabel('O que foi').fill('Padaria');
  await post.getByLabel('Conta ou cartão').selectOption({ label: 'Conta Itaú' });
  await post.getByLabel('Parcelas (opcional)').fill('');
  await post.getByRole('button', { name: 'Salvar' }).dblclick();
  await expect(post.getByRole('status')).toContainText('Salvei: R$ 12,50 · Padaria');
  const bakeries = await sql`select 1 from app.entries where user_id = ${User} and description = 'Padaria'`;
  expect(bakeries).toHaveLength(1);
  await sql.end();
});
