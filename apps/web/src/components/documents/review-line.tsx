import { useId } from 'react';
import { formatBrl } from '@dape/core';
import type { ItemBatch } from '@/server/use-cases/documents/batch-items';
import type { RegistryMatchView } from '@/server/use-cases/proposals/registry-question';
import { WarningIcon } from '../now/icons';
import type { RegistryReply } from '../registry-question';
import type { CategoryOption } from '@/categories';
import { LineCategory } from './line-category';
import { LineOwner } from './line-owner';
import { duplicateInWords, itemDetail, registeredInWords } from './review-wording';

interface Props {
  item: ItemBatch;
  checked: boolean;
  /** Undefined while the question of the line has no answer. */
  answer?: RegistryReply | undefined;
  onToggle: () => void;
  onAnswer: (answer: RegistryReply) => void;
  /** Who the purchase is of, when not the user. */
  owner?: string | undefined;
  onOwner?: (owner: string | null) => void;
  /** The suggested category, or the one the user chose instead. */
  category?: string | null;
  categoryOptions?: readonly CategoryOption[];
  onCategory?: (category: string) => void;
}

/** Whether the line is something already registered: recorded apart, it would count twice. */
function RegisteredChoice({ match, answer, onAnswer }: { match: RegistryMatchView; answer: RegistryReply | undefined; onAnswer: Props['onAnswer'] }) {
  const name = useId();
  const choice = (label: string, value: RegistryReply, chosen: boolean) => (
    <label className="flex min-h-11 items-center gap-2 pr-3">
      <input type="radio" name={name} className="size-5 accent-plum" checked={chosen} onChange={() => onAnswer(value)} />{label}
    </label>
  );
  return (
    <fieldset className="m-0 mb-2 ml-[34px] min-w-0 rounded-xl border-0 bg-sky px-3.5 pt-2.5 pb-1">
      <legend className="sr-only">{registeredInWords(match)}</legend>
      <p aria-hidden="true" className="m-0 text-[15px] leading-[1.35] font-bold">{registeredInWords(match)}</p>
      <div className="flex gap-3">
        {choice('Sim', { id: match.id, reference_month: match.reference_month }, answer !== undefined && answer !== 'apart')}
        {choice('Não', 'apart', answer === 'apart')}
      </div>
    </fieldset>
  );
}

/** One line of the document. The whole row checks and unchecks it. */
export function ReviewLine({ item, checked, answer, onToggle, onAnswer, owner, onOwner, category = null, categoryOptions = [], onCategory }: Props) {
  const line = item.description || 'linha sem descrição';
  const detail = itemDetail(item);
  return (
    <li data-line={item.proposalId} className={`border-t border-line ${item.duplicate === null ? '' : '-mx-5 bg-sky-2 px-5'}`}>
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
      {checked && item.canBeThirdParty && (
        <div className="flex flex-wrap items-start gap-x-1">
          {onOwner && <LineOwner line={line} owner={owner} onOwner={onOwner} installment={item.installment} />}
          {onCategory && owner === undefined && <LineCategory line={line} category={category} options={categoryOptions} onCategory={onCategory} />}
        </div>
      )}
      {checked && item.registered !== null && <RegisteredChoice match={item.registered} answer={answer} onAnswer={onAnswer} />}
    </li>
  );
}
