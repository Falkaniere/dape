import { v7 } from 'uuid';

/** UUID v7 (time-sortable), generated on the server. */
export function newId(): string {
  return v7();
}
