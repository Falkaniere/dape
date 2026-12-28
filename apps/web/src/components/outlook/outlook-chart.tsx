import type { ReferenceMonth } from '@dape/core';
import type { CompleteOutlook } from '@/server/use-cases/get-outlook';
import { shortMonth } from '../months';
import { HEIGHT, START, WIDTH, outlookLayout } from './outlook-layout';

const PLUM = '#3A1D28';
const SKY = 'var(--color-sky)';
const YELLOW = '#FFC02E';

interface Props {
  outlook: Pick<CompleteOutlook, 'steps' | 'marks' | 'atCeiling'>;
  label: string;
  onSelect: (month: ReferenceMonth) => void;
}

/** The staircase: the plum terrain is the balance at the end of each month, the dotted line is zero and the dashed one the other scenario. */
export function OutlookChart({ outlook: { steps, marks, atCeiling }, label, onSelect }: Props) {
  const { step, floor, tops, ceilingTops, marks: placed } = outlookLayout(steps, atCeiling?.balances ?? null, marks);
  const xOf = (i: number) => (i === steps.length ? WIDTH : START + step * i);
  const terrain = `M0 ${floor}H${START}${tops.map((y, i) => `V${y}H${xOf(i + 1)}`).join('')}V${HEIGHT}H0Z`;
  const dashed = ceilingTops && `M${START} ${floor}${ceilingTops.map((y, i) => `V${y}H${START + step * (i + 1)}`).join('')}`;
  const lowest = steps.findIndex((s) => s.referenceMonth === marks.lowest?.referenceMonth);
  const holeStart = steps.findIndex((s) => s.endBalance < 0);
  const nowTop = tops[0] ?? floor;

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label} className="block h-auto w-full bg-sky font-sans">
      <path data-terrain d={terrain} fill={PLUM} />
      {holeStart >= 0 && (
        <>
          <line x1="0" x2={WIDTH} y1={floor} y2={floor} stroke={PLUM} strokeWidth="1.6" strokeDasharray="1.6 5" strokeLinecap="round" />
          <text x={Math.min(xOf(holeStart) + 18, WIDTH - 70)} y={floor - 6} fontSize="12" fill={PLUM} stroke={SKY} strokeWidth="4" paintOrder="stroke">chão, R$ 0</text>
        </>
      )}
      {dashed !== null && <path data-scenario d={dashed} fill="none" stroke={PLUM} strokeWidth="1.8" strokeDasharray="6 4" />}
      {placed.map((m) => (
        <g key={m.text}>
          {m.lineEnd > m.textY + 6 && <path d={`M${m.x} ${m.textY + 6}V${m.lineEnd}`} stroke={PLUM} strokeWidth="1.5" />}
          <text x={m.textX} y={m.textY} fontSize="13.5" fontWeight="700" fill={PLUM} stroke={SKY} strokeWidth="4" paintOrder="stroke">{m.text}</text>
        </g>
      ))}
      {lowest >= 0 && <rect x={xOf(lowest)} y={(tops[lowest] ?? 0) - 1} width={step} height="9" rx="4.5" fill={YELLOW} stroke={PLUM} strokeWidth="1.5" />}
      <circle cx={START + step / 2} cy={nowTop - 10} r="9" fill={YELLOW} stroke={PLUM} strokeWidth="1.5" />
      {steps.map((s, i) => (
        <g key={s.referenceMonth}>
          <text x={START + step * (i + 0.5)} y={HEIGHT - 12} textAnchor="middle" fontSize="11.5" fill="#FFFFFF">{shortMonth(s.referenceMonth)}</text>
          {/* A shortcut for the finger: the arrows and the table do the same by keyboard. */}
          <rect data-step={s.referenceMonth} x={xOf(i)} y="0" width={step} height={HEIGHT} fill="transparent" className="cursor-pointer" onClick={() => onSelect(s.referenceMonth)} />
        </g>
      ))}
    </svg>
  );
}
