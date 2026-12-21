import type { CivilDate } from '@dape/core';
import { civilDate } from '@dape/core';
import type { Clock } from '../ports/clock';

const FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

export class SaoPauloClock implements Clock {
  constructor(private readonly nowSource: () => Date = () => new Date()) {}

  now(): Date {
    return this.nowSource();
  }

  today(): CivilDate {
    return civilDate(FORMAT.format(this.now()));
  }
}
