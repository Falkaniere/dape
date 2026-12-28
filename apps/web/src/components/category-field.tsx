'use client';

import { useId, useState } from 'react';
import { MAX_CATEGORY_LENGTH, NO_CATEGORY, resolveCategory } from '@/categories';
import type { CategoryOption } from '@/categories';
import { BUTTON_CONTORNO, FIELD, LABEL } from './styles';

const NEW = '+new';

interface Props {
  options: readonly CategoryOption[];
  value: string | null;
  onChange: (category: string) => void;
  label?: string;
  disabled?: boolean;
}

/** Choice of category, with room for one the user creates. A new spelling of an existing one picks the existing one. */
export function CategoryField({ options, value, onChange, label = 'Categoria', disabled = false }: Props) {
  const id = useId();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [invalid, setInvalid] = useState(false);
  const known = value === null || options.some((o) => o.id === value) ? options : [...options, { id: value, label: value }];

  function choose(chosen: string) {
    setCreating(chosen === NEW);
    if (chosen !== NEW && chosen !== '') onChange(chosen);
  }
  /** Leaving the field also counts, so that a name that was typed is never lost on saving. */
  function create() {
    if (name.trim() === '') return;
    const category = resolveCategory(name, options.map((o) => o.id));
    setInvalid(category === null);
    if (category === null) return;
    setCreating(false);
    setName('');
    onChange(category);
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={LABEL}>{label}</label>
      <select id={id} className={FIELD} value={creating ? NEW : (value ?? '')} disabled={disabled} onChange={(e) => choose(e.target.value)}>
        <option value="" disabled={value !== null}>{NO_CATEGORY}</option>
        {known.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        <option value={NEW}>Nova categoria…</option>
      </select>
      {creating && (
        <div className="flex gap-2">
          <input
            className={FIELD} aria-label="Nome da nova categoria" placeholder="Nome da nova categoria" maxLength={MAX_CATEGORY_LENGTH} value={name} aria-invalid={invalid}
            onChange={(e) => setName(e.target.value)} onBlur={create}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } }}
          />
          <button type="button" className={`${BUTTON_CONTORNO} flex-none`} onClick={create}>Usar</button>
        </div>
      )}
      {invalid && <p role="alert" className="m-0 text-[15px]">Esse nome não serve. Escolha outro.</p>}
    </div>
  );
}
