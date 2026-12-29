/** The guided steps, in the order of docs/redesign/screens/10a-first-run-card.png. Kept apart so the browser does not load the use case. */
export const FIRST_RUN_STEPS = ['incomes', 'card', 'bills', 'savings'] as const;
export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number];

export function isFirstRunStep(value: unknown): value is FirstRunStep {
  return FIRST_RUN_STEPS.some((step) => step === value);
}
