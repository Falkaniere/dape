import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { BUTTON_TEXT, FIELD } from '../styles';

interface Props {
  /** The line it is about, to tell the buttons of one line from the others'. */
  line: string;
  owner: string | undefined;
  onOwner: (owner: string | null) => void;
  installment?: { number: number; total: number } | null;
}

/** Whose purchase the line is. Someone else's stays in the statement total: the bank charges the user. */
export function LineOwner({ line, owner, onOwner, installment = null }: Props) {
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState('');
  const field = useId();

  function save(e: FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (clean === '') return;
    onOwner(clean);
    setAsking(false);
  }

  if (owner !== undefined) {
    return (
      <div className="ml-[34px] flex flex-col pb-1">
        <p className="m-0 text-[15px] leading-[1.35]">De outra pessoa: {owner}. Entra no total da fatura, não nos seus gastos.</p>
        {installment !== null && installment.number < installment.total && <p className="m-0 pt-0.5 text-[15px] leading-[1.35]">As parcelas que faltam também são de {owner}. As que já estavam anotadas não mudam.</p>}
        <button type="button" aria-label={`É minha: ${line}`} className={`${BUTTON_TEXT} self-start`} onClick={() => onOwner(null)}>É minha</button>
      </div>
    );
  }
  if (!asking) {
    return <button type="button" aria-label={`De outra pessoa: ${line}`} className={`${BUTTON_TEXT} ml-[34px]`} onClick={() => setAsking(true)}>De outra pessoa</button>;
  }
  return (
    <form onSubmit={save} className="m-0 mb-2.5 ml-[34px] flex flex-col gap-1">
      <label htmlFor={field} className="text-[15px]">De quem é?</label>
      <div className="flex gap-2">
        <input id={field} data-owner-draft value={name} maxLength={60} autoFocus autoComplete="off" onChange={(e) => setName(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
        <button type="submit" className={BUTTON_TEXT}>Salvar</button>
      </div>
    </form>
  );
}
