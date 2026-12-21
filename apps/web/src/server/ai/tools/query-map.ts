import { periodOf, formatBR, parseDateText, monthBySpelledOut, summaryProjection } from '@dape/core';
import type { Period, DateCivil } from '@dape/core';
import { getMap } from '../../use-cases/get-map';
import type { MapDependencies } from '../../use-cases/get-map';
import type { Tx } from '../../ports/executor-transactional';
import { inputError, schemaQueryMap, resultOk } from './definitions';
import type { ResultTool } from './definitions';

const error = (content: string): ResultTool => ({ error: true, content });

const ISO_MONTH = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/;
const MONTH_YEAR = /^(0?[1-9]|1[0-2])\/(\d{4})$/;

/** Accepts "2027-02", "2027-02-15", "02/2027" or a date the core understands (e.g. "15/02/2027"). */
function parsePeriod(text: string | null, today: DateCivil): Period | null {
  if (text === null) return null;
  const t = text.trim();
  const iso = ISO_MONTH.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}` as Period;
  const monthYear = MONTH_YEAR.exec(t);
  if (monthYear) return `${monthYear[2]}-${(monthYear[1] as string).padStart(2, '0')}` as Period;
  const date = parseDateText(t, today, 'future');
  return date.ok ? periodOf(date.value) : null;
}

/** Reads the map through the `getMap` use case and returns ready-made sentences from the core. Nothing is written and nothing is recalculated here. */
export async function queryMap(dep: MapDependencies, tx: Tx, inputRaw: unknown): Promise<ResultTool> {
  const input = schemaQueryMap.safeParse(inputRaw);
  if (!input.success) return inputError('query_map');
  const { question, period_text, date_target_text } = input.data;

  if (question === 'spending_for_date') {
    if (date_target_text === null) return error('Pergunte ao usuário até quando ele quer sair do buraco e chame de novo com data_alvo_texto.');
    const today = dep.clock.today();
    const targetRead = parsePeriod(date_target_text, today);
    if (targetRead === null) return error('Não entendi a data alvo. Peça ao usuário o mês e o ano, como 12/2027.');
    const r = await getMap(dep, tx, { mode: 'date', spendingDaily: null, target: targetRead, ifNoneMatch: null });
    if (r.type !== 'ok') return error('Mapa indisponível agora.');
    if (r.body.projection.type === 'incomplete') return resultOk(summaryProjection(r.body.projection, r.body.today).text);
    const target = r.body.target;
    if (target === null) return error('Data alvo fora do alcance.');
    if (r.body.targetImpossible || r.body.spendingDaily === null) {
      return resultOk(`Mesmo sem gastar nada por dia, não dá para sair até ${monthBySpelledOut(target)}.`);
    }
    return resultOk(`Para sair em ${monthBySpelledOut(target)}, gaste no máximo ${formatBR(r.body.spendingDaily)} por dia.`);
  }

  const r = await getMap(dep, tx, { mode: 'spending', spendingDaily: null, target: null, ifNoneMatch: null });
  if (r.type !== 'ok') return error('Mapa indisponível agora.');
  const { projection, today } = r.body;
  if (projection.type === 'incomplete') return resultOk(summaryProjection(projection, today).text);

  switch (question) {
    case 'summary':
    case 'exit_month':
      return resultOk(summaryProjection(projection, today).text);
    case 'spending_daily':
      if (r.body.spendingDaily === null) return error('O gasto diário ainda não foi definido no mapa.');
      return resultOk(`O gasto diário usado no mapa é ${formatBR(r.body.spendingDaily)}.`);
    case 'month_cash': {
      const target = parsePeriod(period_text, today);
      if (target === null) return error('Preciso do mês. Peça ao usuário e chame de novo com period_text, como 03/2027.');
      const step = projection.steps.find((d) => d.period === target);
      if (!step) return error('Esse mês está fora do período calculado.');
      return resultOk(`No fim de ${monthBySpelledOut(target)}, o caixa é ${formatBR(step.cashEndMonth)} e a posição é ${formatBR(step.positionEndMonth)}.`);
    }
    case 'debts': {
      const first = projection.steps[0];
      if (!first) return resultOk('Não há meses calculados.');
      return resultOk(
        `Em ${monthBySpelledOut(first.period)}, vão ${formatBR(first.paymentsDebt)} para dívidas, dos quais ${formatBR(first.interestDebt)} são juros.`,
      );
    }
  }
}
