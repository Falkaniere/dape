import { v7 } from 'uuid';

/** UUID v7 (ordenável no tempo), gerado no servidor. */
export function novoId(): string {
  return v7();
}
