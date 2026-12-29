import type { NowHighlight } from '@/server/use-cases/get-now';

const INCOMPLETE = 'Esta é a sua tela principal. Ela responde quando você informar o que falta.';
const TEXTS: Record<NowHighlight['type'], string> = {
  statement: 'Pronto. Esta é a sua tela principal: quanto ainda cabe na fatura.',
  month_end: 'Pronto. Esta é a sua tela principal: como o mês termina.',
  missing: INCOMPLETE,
  incomplete: INCOMPLETE,
};

/** Shown once, at the end of the first access (docs/redesign/screens/10b-first-run-done.png). */
export function Welcome({ answer, onDismiss }: { answer: NowHighlight['type']; onDismiss: () => void }) {
  return (
    <div className="mx-5 mt-1 flex items-center gap-2 rounded-xl bg-sky py-1.5 pr-1.5 pl-3.5">
      <p role="status" className="m-0 flex-1 text-[15px] leading-[1.35]">{TEXTS[answer]}</p>
      <button type="button" aria-label="Fechar aviso" onClick={onDismiss} className="flex size-11 flex-none items-center justify-center border-0 bg-transparent p-0 text-plum">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
  );
}
