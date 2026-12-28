import { weekdayAndDay } from '../day-wording';
import type { CivilDate } from '@dape/core';

/** The day in big numbers over the weekday; a dash when no day was agreed. */
export function DayBadge({ date }: { date: CivilDate | null }) {
  const [weekday, day] = date === null ? ['sem dia', '–'] : (weekdayAndDay(date, 'short').split(' ') as [string, string]);
  return (
    <span className="w-9 flex-none text-center leading-[1.2]">
      <span className="block font-heading text-[22px] font-bold">{day}</span>{' '}
      <span className="block text-[15px] text-muted">{weekday}</span>
    </span>
  );
}
