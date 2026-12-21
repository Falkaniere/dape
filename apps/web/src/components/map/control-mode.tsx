import { monthBySpelledOut, addMonths } from '@dape/core';
import type { Period, DateCivil } from '@dape/core';
import { periodOf } from '@dape/core';

export type MapMode = 'spending' | 'date';

interface Props {
  mode: MapMode;
  toChangeMode: (m: MapMode) => void;
  target: Period;
  toChangeTarget: (c: Period) => void;
  today: DateCivil;
}

/** Mode A: spending → exit month. Mode B: exit month → spending. */
export function ControlMode({ mode, toChangeMode, target, toChangeTarget, today }: Props) {
  const options = Array.from({ length: 36 }, (_, k) => addMonths(periodOf(today), k));
  return (
    <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
      <legend className="mb-1 text-[17px] font-bold">Como você quer olhar?</legend>
      <label className="flex min-h-11 items-center gap-3 text-base leading-[1.35]">
        <input className="size-5 flex-none accent-highlight" type="radio" name="mode" checked={mode === 'spending'} onChange={() => toChangeMode('spending')} /> Quanto gasto por dia → quando saio
      </label>
      <label className="flex min-h-11 items-center gap-3 text-base leading-[1.35]">
        <input className="size-5 flex-none accent-highlight" type="radio" name="mode" checked={mode === 'date'} onChange={() => toChangeMode('date')} /> Quando quero sair → quanto posso gastar por dia
      </label>
      {mode === 'date' && (
        <>
          <label htmlFor="target" className="mt-2 text-[15px] font-bold">Quero sair até</label>
          <select id="target" value={target} onChange={(e) => toChangeTarget(e.target.value as Period)} className="h-12 rounded-xl border-0 bg-white px-4 text-base text-plum">
            {options.map((c) => <option key={c} value={c}>{monthBySpelledOut(c)}</option>)}
          </select>
        </>
      )}
    </fieldset>
  );
}
