'use client';

import type { CategoryOption } from '@/categories';
import type { SpendingItem } from '@/server/use-cases/spending/get-spending';
import { CategoryField } from '../category-field';
import { dayAndMonth } from '../day-wording';
import { FormError } from '../first-run/form-field';
import { shortBrl } from '../money';
import { TITLE_SECAO } from '../styles';
import { usePost } from './use-post';

/** What has no category yet. The user says what each one was; the app does not guess. */
export function ClassifyList({ items, options, onSaved, send }: { items: readonly SpendingItem[]; options: readonly CategoryOption[]; onSaved: () => void; send: typeof fetch }) {
  const { sending, error, post } = usePost(send, onSaved);
  return (
    <div className="flex flex-col gap-4">
      <h2 className={TITLE_SECAO}>O que foram estes gastos?</h2>
      <FormError message={error} />
      {items.length === 0 && <p role="status" className="m-0">Tudo classificado.</p>}
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {items.map((item) => (
          <li key={item.id}>
            <CategoryField
              label={`${item.description}, ${shortBrl(item.amount)}, ${dayAndMonth(item.date)}`} options={options} value={item.category} disabled={sending}
              onChange={(category) => void post(`/api/transactions/${item.id}/category`, { category })}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
