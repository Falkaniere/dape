import type { CivilDate } from '@dape/core';

/** The product's "today" (America/Sao_Paulo) is computed only on the server and passed to the core as a parameter. */
export interface Clock {
  today(): CivilDate;
  now(): Date;
}
