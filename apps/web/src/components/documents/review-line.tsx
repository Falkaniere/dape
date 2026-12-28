import { formatBrl } from '@dape/core';
import type { ItemBatch } from '@/server/use-cases/documents/batch-items';
import { WarningIcon } from '../now/icons';
import { duplicateInWords, itemDetail } from './review-wording';

/** One line of the document. The whole row checks and unchecks it. */
export function ReviewLine({ item, checked, onToggle }: { item: ItemBatch; checked: boolean; onToggle: () => void }) {
  const detail = itemDetail(item);
  return (
    <li className={`border-t border-line ${item.duplicate === null ? '' : '-mx-5 bg-sky-2 px-5'}`}>
      <label className="flex min-h-[72px] items-center gap-3 py-2.5">
        <input type="checkbox" className="size-[22px] flex-none accent-plum" checked={checked} disabled={item.status === 'needs_data'} onChange={onToggle} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[17px] break-words">{item.description || 'Linha sem descrição'}</span>{' '}
          {detail !== '' && <span className="text-[15px] text-muted">{detail}</span>}{' '}
          {item.duplicate !== null && <strong className="mt-0.5 flex items-start gap-1.5 text-[15px] leading-[1.3]"><WarningIcon />{duplicateInWords(item.duplicate)}</strong>}{' '}
          {item.missing.map((m) => <span key={m.field} className="text-[15px] leading-[1.3] font-bold">Falta: {m.question}</span>)}
        </span>{' '}
        {item.amount !== null && (
          checked
            ? <strong className="text-[17px] whitespace-nowrap">{formatBrl(item.amount)}</strong>
            : <s className="text-[17px] whitespace-nowrap text-muted">{formatBrl(item.amount)}</s>
        )}
      </label>
    </li>
  );
}
