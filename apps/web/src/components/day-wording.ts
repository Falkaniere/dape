import { MONTH_NAMES, weekDay } from '@dape/core';
import type { CivilDate } from '@dape/core';

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;

const dayOf = (date: CivilDate): number => Number(date.slice(8, 10));

/** "5 de fevereiro" */
export function dayAndMonth(date: CivilDate): string {
  return `${dayOf(date)} de ${MONTH_NAMES[Number(date.slice(5, 7)) - 1]}`;
}

/** "18 dez" */
export function dayAndShortMonth(date: CivilDate): string {
  return `${dayOf(date)} ${(MONTH_NAMES[Number(date.slice(5, 7)) - 1] as string).slice(0, 3)}`;
}

/** "segunda, 25"; short: "seg 25" */
export function weekdayAndDay(date: CivilDate, size: 'long' | 'short' = 'long'): string {
  const name = WEEKDAYS[weekDay(date)] as string;
  return size === 'short' ? `${name.slice(0, 3)} ${dayOf(date)}` : `${name}, ${dayOf(date)}`;
}

/** "segunda, 25 de janeiro" */
export function weekdayDayAndMonth(date: CivilDate): string {
  return `${WEEKDAYS[weekDay(date)]}, ${dayAndMonth(date)}`;
}
