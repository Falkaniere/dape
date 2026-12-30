import type { CardDays, CardDaysCorrection } from '@dape/core';
import type { Tx } from './db-transaction-executor';
import type { NewStatement } from './transactions-repository';

export interface CardDaysChange extends Omit<CardDaysCorrection, 'newStatements'> {
  cardId: string;
  days: CardDays;
  newStatements: NewStatement[];
}

export interface CardDaysRepository {
  /** Transactions of the card read from a photo of a statement: the month came printed with them. */
  printedOn(tx: Tx, cardId: string): Promise<ReadonlySet<string>>;
  /** The new days, the dates of the statements and the statement of each moved installment, all in the same transaction. */
  correct(tx: Tx, change: CardDaysChange): Promise<void>;
}
