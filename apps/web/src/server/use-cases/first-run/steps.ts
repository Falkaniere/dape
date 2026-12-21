/** The guided steps, in the order of docs/screens/first-run.dc.html. Kept apart so the browser does not load the use case. */
export const FIRST_RUN_STEPS = ['incomes', 'debts', 'bills', 'savings'] as const;
export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number];
