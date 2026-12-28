'use client';

import type { FormEvent } from 'react';
import { formatBrl } from '@dape/core';
import { MAX_CATEGORY_LENGTH, resolveCategory } from '@/categories';
import type { CategoryOption } from '@/categories';
import type { SpendingCategory } from '@/server/use-cases/spending/get-spending';
import { Button } from '../button';
import { FormError, FormField } from '../first-run/form-field';
import { BUTTON_TEXT, TITLE_SECAO } from '../styles';
import { usePost } from '../use-post';

interface Props {
  /** null: a new category. */
  category: SpendingCategory | null;
  options: readonly CategoryOption[];
  period: 'fatura' | 'mês';
  onSaved: () => void;
  send: typeof fetch;
}

/** The most the user wants to spend in a category. It is their choice: the app never suggests one. */
export function CeilingForm({ category, options, period, onSaved, send }: Props) {
  const { sending, error, post } = usePost(send, onSaved);
  const save = (name: string, amount: string | null) => void post('/api/category-ceilings', { category: name, amount_text: amount });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const typed = String(f.get('ceiling-category') ?? '');
    const amount = String(f.get('ceiling-amount') ?? '').trim();
    save(category?.id ?? resolveCategory(typed, options.map((o) => o.id)) ?? typed, amount === '' ? null : amount);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h2 className={TITLE_SECAO}>{category === null ? 'Nova categoria' : `Teto de ${category.label}`}</h2>
      {category === null && <FormField id="ceiling-category" label="Nome da categoria" maxLength={MAX_CATEGORY_LENGTH} />}
      <FormField
        id="ceiling-amount" label={category === null ? `Teto por ${period} (opcional)` : `Quanto no máximo por ${period}?`} inputMode="decimal" placeholder="450"
        required={category !== null} defaultValue={category?.ceiling == null ? '' : formatBrl(category.ceiling).replace(/^R\$\s*/, '')}
      />
      <Button type="submit" className="h-[52px] text-lg" disabled={sending}>Salvar</Button>
      {category !== null && category.ceiling !== null && (
        <button type="button" className={BUTTON_TEXT} disabled={sending} onClick={() => save(category.id ?? '', null)}>Tirar o teto</button>
      )}
      <FormError message={error} />
    </form>
  );
}
