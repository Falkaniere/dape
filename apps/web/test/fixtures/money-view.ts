import { getMoney } from '@/server/use-cases/get-money';
import type { Money } from '@/server/use-cases/get-money';
import { TODAY, nowSnapshot } from './now-snapshot';

/** Seu dinheiro with the brief's numbers. */
export const moneyView = (over: Partial<Money> = {}): Money => ({ ...getMoney(nowSnapshot, TODAY), ...over });
