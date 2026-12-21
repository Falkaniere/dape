import type { DateCivil } from '@dape/core';
import { dateCivil } from '@dape/core';
import type { Clock } from '../ports/clock';

const Format = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/sao_paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

export class ClockSaoPaulo implements Clock {
  constructor(private readonly nowSource: () => Date = () => new Date()) {}

  now(): Date {
    return this.nowSource();
  }

  today(): DateCivil {
    return dateCivil(Format.format(this.now()));
  }
}
