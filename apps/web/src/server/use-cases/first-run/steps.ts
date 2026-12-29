/** The guided steps, in the order of docs/redesign/screens/10a-first-run-card.png. Kept apart so the browser does not load the use case. */
export const FIRST_RUN_STEPS = ['incomes', 'card', 'bills', 'savings'] as const;
export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number];

export interface Origin {
  href: string;
  label: string;
}

/** Screens that open a single step, to correct one thing, and get the user back. */
const ORIGINS = new Map<unknown, Origin>([
  ['accounts', { href: '/accounts', label: 'Voltar para Contas' }],
  ['now', { href: '/now', label: 'Voltar para Agora' }],
]);

export function originOf(value: unknown): Origin | null {
  return ORIGINS.get(value) ?? null;
}

export function isFirstRunStep(value: unknown): value is FirstRunStep {
  return FIRST_RUN_STEPS.some((step) => step === value);
}
