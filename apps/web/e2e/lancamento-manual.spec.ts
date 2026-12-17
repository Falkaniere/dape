import { expect, test } from '@playwright/test';
import { banco, entrarComoNovoUsuario } from './apoio';

const USUARIO = 'e2e00000-0000-4000-8000-000000000033';

test('cadastra cartão, lança TV em 10x, vê as parcelas nas faturas certas, desfaz e o clique duplo não duplica', async ({ page, context }) => {
  await entrarComoNovoUsuario(context, USUARIO);
  await page.goto('/contas');
  await expect(page.getByRole('heading', { name: 'Contas', exact: true })).toBeVisible();

  await page.getByText('Cadastrar conta, cartão ou conta a pagar').click();
  const novaConta = page.getByRole('form', { name: 'Nova conta', exact: true });
  await novaConta.getByLabel('Nome da conta').fill('Conta Itaú');
  await novaConta.getByRole('button', { name: 'Salvar conta', exact: true }).click();
  await expect(novaConta.getByRole('status')).toHaveText('Salvo.');

  const novoCartao = page.getByRole('form', { name: 'Novo cartão' });
  await expect(novoCartao.getByLabel('Paga pela conta').locator('option')).toHaveCount(1);
  await novoCartao.getByLabel('Nome do cartão').fill('Itaú Visa');
  await novoCartao.getByLabel('Dia que a fatura fecha').fill('3');
  await novoCartao.getByLabel('Dia que a fatura vence').fill('10');
  await novoCartao.getByRole('button', { name: 'Salvar cartão' }).click();
  await expect(novoCartao.getByRole('status')).toHaveText('Salvo.');

  const lancar = page.getByRole('region', { name: 'Lançar um gasto ou uma entrada' });
  await expect(lancar.getByLabel('Conta ou cartão').locator('option')).toHaveCount(3);
  await lancar.getByLabel('Valor').fill('1.800');
  await lancar.getByLabel('O que foi').fill('TV');
  await lancar.getByLabel('Conta ou cartão').selectOption({ label: 'Itaú Visa' });
  await lancar.getByLabel('Parcelas (opcional)').fill('10x');
  await lancar.getByRole('button', { name: 'Salvar' }).click();
  await expect(lancar.getByRole('status')).toContainText('Salvei: R$ 1.800,00 em 10x · TV · hoje · Itaú Visa');
  await expect(lancar.getByText('Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.')).toBeVisible();

  // 10 parcelas nas faturas certas (compra em 05/01/2027, fecha dia 3 → 1ª fatura em fevereiro)
  const sql = banco();
  const faturas = await sql`
    select f.competencia::text as c, p.valor_centavos::int as v
      from app.parcelas p join app.faturas f on f.id = p.fatura_id
     where p.user_id = ${USUARIO} order by p.numero`;
  expect(faturas.map((r) => r['c'])).toEqual(['2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01', '2027-06-01', '2027-07-01', '2027-08-01', '2027-09-01', '2027-10-01', '2027-11-01']);
  expect(faturas.every((r) => r['v'] === 18000)).toBe(true);
  await expect(page.getByRole('region', { name: 'Parcelas' })).toContainText('TV · acaba em novembro de 2027');

  // Desfazer: as parcelas somem da tela
  await lancar.getByRole('button', { name: 'Desfazer' }).click();
  await expect(lancar.getByText(/Desfeito\./)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Parcelas' })).toHaveCount(0);
  const [{ n }] = (await sql`select count(*)::int as n from app.lancamentos where user_id = ${USUARIO} and desfeito_em is null`) as unknown as [{ n: number }];
  expect(n).toBe(0);

  // Clique duplo em "Salvar" cria 1 lançamento só
  await lancar.getByLabel('Valor').fill('12,50');
  await lancar.getByLabel('O que foi').fill('Padaria');
  await lancar.getByLabel('Conta ou cartão').selectOption({ label: 'Conta Itaú' });
  await lancar.getByLabel('Parcelas (opcional)').fill('');
  await lancar.getByRole('button', { name: 'Salvar' }).dblclick();
  await expect(lancar.getByRole('status')).toContainText('Salvei: R$ 12,50 · Padaria');
  const padarias = await sql`select 1 from app.lancamentos where user_id = ${USUARIO} and descricao = 'Padaria'`;
  expect(padarias).toHaveLength(1);
  await sql.end();
});
