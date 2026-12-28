import type { Category } from '@/server/validation/transaction-input';

/** Without zod, so that the screens can import it. The type makes sure no category of the validation is missing. */
const LABELS: Record<Category, string> = {
  mercado: 'Mercado', restaurantes: 'Comer fora', transporte: 'Transporte', moradia: 'Casa', accounts: 'Contas', saude: 'Saúde',
  educacao: 'Educação', lazer: 'Lazer', compras: 'Compras', debts: 'Dívidas', outros: 'Outros',
};
export const FIXED_CATEGORIES = Object.keys(LABELS) as Category[];
export const NO_CATEGORY = 'Sem categoria';
export const MAX_CATEGORY_LENGTH = 40;

export interface CategoryOption {
  /** What is stored: a key of the fixed list, or the name itself when the user created it. */
  id: string;
  label: string;
}

const isFixed = (id: string): id is Category => Object.hasOwn(LABELS, id);
const fold = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function categoryLabel(id: string): string {
  return isFixed(id) ? LABELS[id] : id;
}

/** Fixed categories first, then the ones the user created. */
export function categoryOptions(used: readonly string[] = []): CategoryOption[] {
  const own = [...new Set(used)].filter((id) => !isFixed(id)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return [...FIXED_CATEGORIES, ...own].map((id) => ({ id, label: categoryLabel(id) }));
}

/** Text typed by the user → the category to store. An existing one wins over a new spelling of it. Null when it is not a name. */
export function resolveCategory(text: string, own: readonly string[] = []): string | null {
  const name = text.trim().replace(/\s+/g, ' ');
  if (name === '' || name.length > MAX_CATEGORY_LENGTH || fold(name) === fold(NO_CATEGORY)) return null;
  const known = categoryOptions(own).find((o) => o.id === name || fold(o.label) === fold(name));
  return known?.id ?? name;
}
