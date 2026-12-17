import type { DataCivil } from '@dape/core';
import { dataCivil } from '@dape/core';
import type { Relogio } from '../portas/relogio';

const FORMATO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

export class RelogioSaoPaulo implements Relogio {
  constructor(private readonly fonteDeAgora: () => Date = () => new Date()) {}

  agora(): Date {
    return this.fonteDeAgora();
  }

  hoje(): DataCivil {
    return dataCivil(FORMATO.format(this.agora()));
  }
}
