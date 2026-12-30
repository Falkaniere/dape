/** Shared visual classes (docs/screens): appearance only, no logic. */
export const FIELD = 'h-12 w-full rounded-xl border border-field-border bg-white px-4 text-base text-plum placeholder:text-muted';
export const LABEL = 'text-[15px] font-bold';
export const CARD = 'flex flex-col gap-3 rounded-2xl bg-white p-4';
export const TITLE_SECAO = 'm-0 font-heading text-xl font-bold';
export const BUTTON_CONTORNO = 'flex min-h-11 items-center justify-center rounded-[10px] border border-plum bg-transparent px-4 text-base text-plum no-underline';
export const BUTTON_TEXT = 'min-h-11 self-start border-0 bg-transparent p-0 text-base text-plum underline underline-offset-[3px]';
/** A card around a single `Folded`. */
export const FOLDED_CARD = 'rounded-2xl bg-white px-4 font-bold [&>details]:border-t-0';
/** Hatched parts of the bars: what is not the user's, and what passed the ceiling. */
export const HATCHED_PLUM = 'bg-[repeating-linear-gradient(135deg,var(--color-plum)_0_2px,var(--color-mist)_2px_5px)]';
export const HATCHED_ALERT = 'bg-[repeating-linear-gradient(135deg,var(--color-alert)_0_3px,var(--color-alert-soft)_3px_6px)]';
export const WARNING = 'rounded-xl bg-white px-4 py-3 text-[15px] leading-[1.4]';
