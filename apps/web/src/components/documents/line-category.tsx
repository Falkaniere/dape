import { useState } from 'react';
import { NO_CATEGORY, categoryLabel } from '@/categories';
import type { CategoryOption } from '@/categories';
import { CategoryField } from '../category-field';
import { BUTTON_TEXT } from '../styles';

interface Props {
  /** The line it is about, to tell the buttons of one line from the others'. */
  line: string;
  category: string | null;
  options: readonly CategoryOption[];
  onCategory: (category: string) => void;
}

/** The category the reading suggested. It is only a suggestion: one tap changes it. */
export function LineCategory({ line, category, options, onCategory }: Props) {
  const [choosing, setChoosing] = useState(false);
  const label = category === null ? NO_CATEGORY : categoryLabel(category);

  if (!choosing) {
    return <button type="button" aria-label={`Trocar categoria de ${line}: ${label}`} className={`${BUTTON_TEXT} ml-[34px]`} onClick={() => setChoosing(true)}>{label}</button>;
  }
  return (
    <div className="mb-2.5 ml-[34px] min-w-0 flex-1 basis-full">
      <CategoryField
        label={`Categoria de ${line}`} options={options} value={category}
        onChange={(chosen) => {
          onCategory(chosen);
          setChoosing(false);
        }}
      />
    </div>
  );
}
