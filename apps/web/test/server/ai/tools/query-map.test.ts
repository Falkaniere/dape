import { describe, expect, it } from 'vitest';
import { queryMap } from '@/server/ai/tools/query-map';
import { TX, readOnlyDependencies, golden01 } from './support';

const nullValue = { reference_month_text: null, target_date_text: null };

describe('query_map', () => {
  const { dep, calls } = readOnlyDependencies(golden01.snapshot, golden01.today);

  it('summary brings the core\'s sentence with golden 01\'s exit month', async () => {
    const r = await queryMap(dep, TX, { question: 'summary', ...nullValue });
    expect(r.error).toBe(false);
    expect(r.content).toContain('Você sai do buraco em fevereiro de 2027');
    expect(calls.writes).toBe(0);
  });

  it('spending_for_date returns the core\'s spending (R$ 54,40 for Feb/2027)', async () => {
    const r = await queryMap(dep, TX, { question: 'spending_for_date', reference_month_text: null, target_date_text: '02/2027' });
    expect(r.content).toContain('fevereiro de 2027');
    expect(r.content).toMatch(/54,40/);
  });

  it('spending_for_date without a date asks for the date with a short instruction', async () => {
    const r = await queryMap(dep, TX, { question: 'spending_for_date', ...nullValue });
    expect(r.error).toBe(true);
  });

  it('month_cash reads the step of the requested month', async () => {
    const r = await queryMap(dep, TX, { question: 'month_cash', reference_month_text: '2027-01', target_date_text: null });
    expect(r.error).toBe(false);
    expect(r.content).toMatch(/No fim de janeiro de 2027, o caixa é R\$/);
  });

  it('month_cash without an understood month is an error with an instruction', async () => {
    const r = await queryMap(dep, TX, { question: 'month_cash', ...nullValue });
    expect(r.error).toBe(true);
  });

  it('daily_spending and debts answer with sentences from the code', async () => {
    expect((await queryMap(dep, TX, { question: 'daily_spending', ...nullValue })).content).toMatch(/R\$ 50,00/);
    expect((await queryMap(dep, TX, { question: 'debts', ...nullValue })).content).toMatch(/para dívidas/);
  });

  it('invalid input comes back as an error', async () => {
    expect((await queryMap(dep, TX, { question: 'nada' })).error).toBe(true);
  });
});
