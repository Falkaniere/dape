import { calculatedStatements } from '../projection/effects';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import { add, cents } from '../types/brands';
import type { Cents, CivilDate } from '../types/brands';
import { openStatement } from './open-statement';
import type { OpenStatement } from './open-statement';
import { statementDepartures } from './statement-departures';
import type { StatementLine } from './statement-lines';

export interface OpenSpending {
  /** One per active card. */
  statements: OpenStatement[];
  lines: StatementLine[];
  /** Paid while the statements are still open: it lowers what is owed, not what was spent. */
  advance: Cents;
}

/** What the user is spending now: every line of the open statement of each active card. */
export function openSpending(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear): OpenSpending {
  const statements = s.cards.filter((c) => !c.archived).map((card) => openStatement(s, card, today, holidaysByYear));
  const calculated = calculatedStatements(s, holidaysByYear);
  const departure = statementDepartures(s, holidaysByYear);
  const open = statements.map((o) => {
    const statement = calculated.find((f) => f.cardId === o.cardId && f.referenceMonth === o.referenceMonth);
    const advance = departure(o.cardId, o.referenceMonth)?.advance ?? 0;
    return { lines: statement?.lines ?? [], advance: cents(Math.min(advance, Math.max(0, statement?.total ?? 0))) };
  });
  return { statements, lines: open.flatMap((o) => o.lines), advance: add(...open.map((o) => o.advance)) };
}
