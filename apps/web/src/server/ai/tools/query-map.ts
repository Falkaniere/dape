import { referenceMonthOf, formatBrl, parseDateText, monthInWords, projectionSummary } from '@dape/core';
import type { ReferenceMonth, CivilDate } from '@dape/core';
import { getMap } from '../../use-cases/get-map';
import type { MapDependencies } from '../../use-cases/get-map';
import type { Tx } from '../../ports/db-transaction-executor';
import { inputError, queryMapSchema, resultOk } from './definitions';
import type { ToolResult } from './definitions';

const error = (content: string): ToolResult => ({ error: true, content });

const ISO_MONTH = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/;
const MONTH_YEAR = /^(0?[1-9]|1[0-2])\/(\d{4})$/;

/** Accepts "2027-02", "2027-02-15", "02/2027" or a date the core understands (e.g. "15/02/2027"). */
function parseReferenceMonth(text: string | null, today: CivilDate): ReferenceMonth | null {
  if (text === null) return null;
  const t = text.trim();
  const iso = ISO_MONTH.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}` as ReferenceMonth;
  const yearMonth = MONTH_YEAR.exec(t);
  if (yearMonth) return `${yearMonth[2]}-${(yearMonth[1] as string).padStart(2, '0')}` as ReferenceMonth;
  const date = parseDateText(t, today, 'future');
  return date.ok ? referenceMonthOf(date.value) : null;
}

/** Reads the map through the `getMap` use case and returns ready-made sentences from the core. Nothing is written and nothing is recalculated here. */
export async function queryMap(dep: MapDependencies, tx: Tx, rawInput: unknown): Promise<ToolResult> {
  const input = queryMapSchema.safeParse(rawInput);
  if (!input.success) return inputError('query_map');
  const { question, reference_month_text, target_date_text } = input.data;

  if (question === 'spending_for_date') {
    if (target_date_text === null) return error('Pergunte ao usuário até quando ele quer sair do buraco e chame de novo com data_alvo_texto.');
    const today = dep.clock.today();
    const readTarget = parseReferenceMonth(target_date_text, today);
    if (readTarget === null) return error('Não entendi a data alvo. Peça ao usuário o mês e o ano, como 12/2027.');
    const r = await getMap(dep, tx, { mode: 'date', dailySpending: null, target: readTarget, ifNoneMatch: null });
    if (r.type !== 'ok') return error('Mapa indisponível agora.');
    if (r.body.projection.type === 'incomplete') return resultOk(projectionSummary(r.body.projection, r.body.today).text);
    const target = r.body.target;
    if (target === null) return error('Data alvo fora do alcance.');
    if (r.body.impossibleTarget || r.body.dailySpending === null) {
      return resultOk(`Mesmo sem gastar nada por dia, não dá para sair até ${monthInWords(target)}.`);
    }
    return resultOk(`Para sair em ${monthInWords(target)}, gaste no máximo ${formatBrl(r.body.dailySpending)} por dia.`);
  }

  const r = await getMap(dep, tx, { mode: 'spending', dailySpending: null, target: null, ifNoneMatch: null });
  if (r.type !== 'ok') return error('Mapa indisponível agora.');
  const { projection, today } = r.body;
  if (projection.type === 'incomplete') return resultOk(projectionSummary(projection, today).text);

  switch (question) {
    case 'summary':
    case 'output_month':
      return resultOk(projectionSummary(projection, today).text);
    case 'daily_spending':
      if (r.body.dailySpending === null) return error('O gasto diário ainda não foi definido no mapa.');
      return resultOk(`O gasto diário usado no mapa é ${formatBrl(r.body.dailySpending)}.`);
    case 'month_cash': {
      const target = parseReferenceMonth(reference_month_text, today);
      if (target === null) return error('Preciso do mês. Peça ao usuário e chame de novo com competencia_texto, como 03/2027.');
      const step = projection.steps.find((d) => d.referenceMonth === target);
      if (!step) return error('Esse mês está fora do período calculado.');
      return resultOk(`No fim de ${monthInWords(target)}, o caixa é ${formatBrl(step.monthEndCash)} e a posição é ${formatBrl(step.monthEndPosition)}.`);
    }
    case 'debts': {
      const first = projection.steps[0];
      if (!first) return resultOk('Não há meses calculados.');
      return resultOk(
        `Em ${monthInWords(first.referenceMonth)}, vão ${formatBrl(first.debtPayments)} para dívidas, dos quais ${formatBrl(first.debtInterest)} são juros.`,
      );
    }
  }
}
