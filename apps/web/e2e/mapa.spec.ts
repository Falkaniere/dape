import { expect, test } from '@playwright/test';
import { banco, entrarComoNovoUsuario } from './apoio';

const USUARIO = 'e2e00000-0000-4000-8000-000000000036';
const CONTA = 'e2e00000-0000-4000-8000-0000000036c1';
const EMPRESTIMO = 'e2e00000-0000-4000-8000-0000000036e1';

test.beforeAll(async () => {
  const sql = banco();
  await sql`insert into auth.users (id, email) values (${USUARIO}, 'mapa@teste.dev') on conflict do nothing`;
  await sql`insert into app.contas (id, user_id, nome, tipo) values (${CONTA}, ${USUARIO}, 'Conta corrente', 'corrente')`;
  await sql`insert into app.saldos_informados (user_id, conta_id, data, valor_centavos) values (${USUARIO}, ${CONTA}, '2026-12-31', 50000)`;
  await sql`insert into app.rendas (user_id, tipo, valor_centavos, dia, inicio, conta_id) values (${USUARIO}, 'fixa', 520000, 5, '2027-01-01', ${CONTA})`;
  for (const [d, v, dia] of [['Aluguel', 140000, 5], ['Luz e condomínio', 31000, 18], ['Internet', 10000, 21], ['Escola', 64000, 28]] as const) {
    await sql`insert into app.compromissos (user_id, descricao, valor_centavos, recorrencia, dia_vencimento, inicio) values (${USUARIO}, ${d}, ${v}, 'mensal', ${dia}, '2027-01-01')`;
  }
  await sql`insert into app.lancamentos (id, user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, parcelas) values (${EMPRESTIMO}, ${USUARIO}, 'despesa', 279000, 279000, '2027-01-01', ${CONTA}, 9)`;
  const linhas = Array.from({ length: 9 }, (_, k) => ({ user_id: USUARIO, lancamento_id: EMPRESTIMO, numero: k + 1, total: 9, valor_centavos: 31000, vence_em: `2027-0${k + 1}-10`, competencia: `2027-0${k + 1}-01` }));
  await sql`insert into app.parcelas ${sql(linhas)}`;
  await sql`update app.preferencias set gasto_diario_centavos = 5000 where user_id = ${USUARIO}`;
  await sql.end();
});

test('o Mapa reproduz o golden 01, mexer no controle não grava e o alerta de caixa aparece', async ({ page, context }) => {
  await entrarComoNovoUsuario(context, USUARIO);
  await page.goto('/mapa');
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Você sai do buraco em fevereiro de 2027');
  await expect(page.locator('[data-degrau]').first()).toBeVisible();
  expect(await page.locator('[data-degrau]').count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByText('o chão', { exact: true })).toBeVisible();

  const escritas: string[] = [];
  page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method())) escritas.push(`${r.method()} ${r.url()}`); });
  await page.getByRole('slider').fill('300');
  await expect(page.getByRole('heading', { level: 2 })).not.toContainText('fevereiro de 2027');
  await page.getByRole('slider').fill('0');
  await expect(page.getByRole('heading', { level: 2 })).toContainText('janeiro de 2027');
  expect(escritas).toEqual([]);
});
