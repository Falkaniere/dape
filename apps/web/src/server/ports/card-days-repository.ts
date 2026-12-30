import type { CardDays, CardDaysCorrection } from '@dape/core';
import type { Tx } from './db-transaction-executor';
import type { NewStatement } from './transactions-repository';

export interface CardDaysChange extends Omit<CardDaysCorrection, 'newStatements'> {
  cardId: string;
  days: CardDays;
  newStatements: NewStatement[];
}

export interface CardDaysRepository {
  /** The new days, the dates of the statements and the statement of each moved installment, all in the same transaction. */
  correct(tx: Tx, change: CardDaysChange): Promise<void>;
}
