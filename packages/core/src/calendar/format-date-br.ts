import type { CivilDate } from '../types/brands';

/** '2027-02-10' → '10/02/2027'. */
export function formatBrDate(d: CivilDate): string {
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}
