import { monthInWords, addMonths } from '@dape/core';
import type { ReferenceMonth, CivilDate } from '@dape/core';
import { referenceMonthOf } from '@dape/core';

export type MapMode = 'spending' | 'date';

interface Props {
  mode: MapMode;
  onChangeMode: (m: MapMode) => void;
  target: ReferenceMonth;
  onChangeTarget: (c: ReferenceMonth) => void;
  today: CivilDate;
}

/** Mode A: spending → exit month. Mode B: exit month → spending. */
export function ModeControl({ mode, onChangeMode, target, onChangeTarget, today }: Props) {
  const options = Array.from({ length: 36 }, (_, k) => addMonths(referenceMonthOf(today), k));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-bold">Como você quer olhar?</legend>
      <label className="flex min-h-11 items-center gap-2">
        <input type="radio" name="mode" checked={mode === 'spending'} onChange={() => onChangeMode('spending')} /> Quanto gasto por dia → quando saio
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="radio" name="mode" checked={mode === 'date'} onChange={() => onChangeMode('date')} /> Quando quero sair → quanto posso gastar por dia
      </label>
      {mode === 'date' && (
        <>
          <label htmlFor="target">Quero sair até</label>
          <select id="target" value={target} onChange={(e) => onChangeTarget(e.target.value as ReferenceMonth)} className="min-h-11">
            {options.map((c) => <option key={c} value={c}>{monthInWords(c)}</option>)}
          </select>
        </>
      )}
    </fieldset>
  );
}
