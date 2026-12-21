import { describe, expect, it } from 'vitest';
import { queryMap } from '@/server/ai/tools/query-map';
import { TX, dependenciesOnlyReading, golden01 } from './support';

const nulls = { period_text: null, date_target_text: null };

describe('query_map', () => {
  const { dep, calls } = dependenciesOnlyReading(golden01.snapshot, golden01.today);

  it('the summary brings the core\'s sentence with golden 01\'s exit month', async () => {
    const r = await queryMap(dep, TX, { question: 'summary', ...nulls });
    expect(r.error).toBe(false);
    expect(r.content).toContain('Você sai do buraco em fevereiro de 2027');
    expect(calls.writes).toBe(0);
  });

  it('spending_for_date returns the core\'s spending (R$ 54,40 for Feb/2027)', async () => {
    const r = await queryMap(dep, TX, { question: 'spending_for_date', period_text: null, date_target_text: '02/2027' });
    expect(r.content).toContain('fevereiro de 2027');
    expect(r.content).toMatch(/54,40/);
  });

  it('spending_for_date without a date asks for the date with a short instruction', async () => {
    const r = await queryMap(dep, TX, { question: 'spending_for_date', ...nulls });
    expect(r.error).toBe(true);
  });

  it('month_cash reads the step of the requested month', async () => {
    const r = await queryMap(dep, TX, { question: 'month_cash', period_text: '2027-01', date_target_text: null });
    expect(r.error).toBe(false);
    expect(r.content).toMatch(/No fim de janeiro de 2027, o caixa é R\$/);
  });

  it('month_cash without an understood month is an error with an instruction', async () => {
    const r = await queryMap(dep, TX, { question: 'month_cash', ...nulls });
    expect(r.error).toBe(true);
  });

  it('spending_daily and debts answer with sentences from the code', async () => {
    expect((await queryMap(dep, TX, { question: 'spending_daily', ...nulls })).content).toMatch(/R\$ 50,00/);
    expect((await queryMap(dep, TX, { question: 'debts', ...nulls })).content).toMatch(/para dívidas/);
  });

  it('invalid input comes back as an error', async () => {
    expect((await queryMap(dep, TX, { question: 'nothing' })).error).toBe(true);
  });
});
