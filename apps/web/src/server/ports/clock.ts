import type { DateCivil } from '@dape/core';

/** The product's "today" (America/Sao_Paulo) is computed only on the server and passed as a parameter to the core. */
export interface Clock {
  today(): DateCivil;
  now(): Date;
}
