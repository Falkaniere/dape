import type { SpendingCategory } from '@/server/use-cases/spending/get-spending';
import { shortBrl } from '../money';

const HATCHED = 'bg-[repeating-linear-gradient(135deg,var(--color-alert)_0_3px,#fff_3px_7px)]';

function Bar({ spent, ceiling }: { spent: number; ceiling: number }) {
  const within = Math.max(0, Math.min(spent, ceiling));
  const over = Math.max(0, spent - ceiling);
  return (
    <span aria-hidden="true" className="relative flex h-3 overflow-visible rounded-full bg-sky-2">
      <span className={`bg-plum ${over > 0 ? 'rounded-l-full' : 'rounded-full'}`} style={{ flex: `${within} 0 0` }} />
      <span className="w-0.5 flex-none" />
      <span className={`absolute inset-y-[-4px] w-0.5 bg-plum ${over > 0 ? '' : 'right-0'}`} style={over > 0 ? { left: `${(ceiling / spent) * 100}%` } : {}} />
      <span className={over > 0 ? `rounded-r-full ${HATCHED}` : ''} style={{ flex: `${over > 0 ? over : Math.max(0, ceiling - within)} 0 0` }} />
    </span>
  );
}

function Verdict({ spent, left }: { spent: number; left: NonNullable<SpendingCategory['left']> }) {
  if (left < 0) return <span className="flex items-center gap-1.5 text-[15px] font-bold text-alert"><span aria-hidden="true">↑</span>{shortBrl(Math.abs(left) as typeof left)} acima</span>;
  if (left === 0) return <span className="text-[15px]">Chegou no teto</span>;
  return <span className="text-[15px] text-green">{spent <= 0 && 'Nada gasto. '}Cabem mais {shortBrl(left)}</span>;
}

/** One category. Tapping it sets the ceiling; what is not classified yet asks to be. */
export function CategoryRow({ category, onOpen }: { category: SpendingCategory; onOpen: () => void }) {
  const { id, label, spent, ceiling, left } = category;
  const hint = id === null ? 'Classificar' : ceiling === null ? 'Definir teto' : null;
  return (
    <li className="border-t border-line-light">
      <button type="button" onClick={onOpen} className="flex min-h-14 w-full flex-col gap-1.5 border-0 bg-transparent px-0 py-3 text-left text-plum">
        <span className="flex w-full flex-wrap items-baseline justify-between gap-x-3 text-[17px]">
          <strong className="min-w-0 break-words">{label}</strong>{' '}
          <span className="whitespace-nowrap">{shortBrl(spent)}{ceiling !== null && <>{' '}<span className="text-muted">de {shortBrl(ceiling)}</span></>}</span>
        </span>{' '}
        {ceiling !== null && left !== null && <span className="flex w-full flex-col gap-1.5"><Bar spent={spent} ceiling={ceiling} /><Verdict spent={spent} left={left} /></span>}
        {hint !== null && <span className="text-[15px] underline underline-offset-[3px]">{hint}</span>}
      </button>
    </li>
  );
}
