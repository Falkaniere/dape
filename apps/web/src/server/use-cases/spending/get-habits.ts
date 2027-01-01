import { cardPace, completeCycles, nationalBankHolidays, spendingHabits } from '@dape/core';
import type { Cents, CivilDate, Snapshot, SpendingHabits } from '@dape/core';
import { getNow } from '../get-now';
import type { NowMonthEnd } from '../get-now';

export interface CardHabits {
  cardName: string;
  /** Complete closed statements found, up to 3. */
  statements: number;
  /** Usual spending of one statement; null without any. */
  perCycle: Cents | null;
  /** null while there are not 3. */
  habits: SpendingHabits | null;
}

export interface Habits {
  cards: CardHabits[];
  /** How the month the open statement is due ends if the spending goes on. An estimate. */
  monthEnd: Pick<NowMonthEnd, 'referenceMonth' | 'endBalance'> | null;
}

/** The spending patterns of each card in use, or only of `cardIds`. */
export function getHabits(s: Snapshot, today: CivilDate, cardIds?: ReadonlySet<string>): Habits {
  const cards = s.cards.filter((c) => !c.archived && (cardIds === undefined || cardIds.has(c.id)));
  const { highlight } = getNow(s, today);
  return {
    cards: cards.map((card) => ({
      cardName: card.name,
      statements: completeCycles(s, card, today, nationalBankHolidays).length,
      perCycle: cardPace(s, card, today, nationalBankHolidays)?.perCycle ?? null,
      habits: spendingHabits(s, card, today, nationalBankHolidays),
    })),
    monthEnd: highlight.type === 'statement' && highlight.pace !== null ? { referenceMonth: highlight.referenceMonth, endBalance: highlight.pace.monthEnd } : null,
  };
}
