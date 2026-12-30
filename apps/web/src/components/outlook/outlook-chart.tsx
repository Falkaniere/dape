import type { ReferenceMonth } from '@dape/core';
import type { CompleteOutlook } from '@/server/use-cases/get-outlook';
import { shortMonth } from '../months';
import { markOf, plainAmount } from './wording';
import { PHONE, WIDE, outlookLayout } from './outlook-layout';

const PLUM = '#3A1D28';
const SKY = 'var(--color-sky)';
/** The installments color: the other scenario stays behind the terrain. */
const LIGHT = '#8A6372';
const YELLOW = '#FFC02E';
const RED = '#A82E18';
/** Of a digit, as a part of the size of the letter. */
const DIGIT = 0.62;

interface Props {
  outlook: Pick<CompleteOutlook, 'steps' | 'marks' | 'atCeiling'>;
  label: string;
  onSelect: (month: ReferenceMonth) => void;
  /** On a computer: larger, with the amount of each month on its step. */
  wide?: boolean;
  /** Index of the chosen month, marked on its step on a phone. */
  chosen?: number;
}

/** The staircase: the plum terrain is the balance at the end of each month, the dotted line is zero and the dashed, lighter one the other scenario. */
export function OutlookChart({ outlook: { steps, marks, atCeiling }, label, onSelect, wide = false, chosen }: Props) {
  const frame = wide ? WIDE : PHONE;
  const { width, height, start, scale, amountRoom } = frame;
  const { step, floor, tops, ceilingTops, marks: placed, floorTextX } = outlookLayout(steps, atCeiling?.balances ?? null, marks, frame);
  const amounts = wide ? steps.map((s) => plainAmount(s.endBalance)) : [];
  const amountSize = Math.min(18, (step - 6) / (DIGIT * Math.max(1, ...amounts.map((a) => a.length))));
  const xOf = (i: number) => (i === steps.length ? width : start + step * i);
  const terrain = `M0 ${floor}H${start}${tops.map((y, i) => `V${y}H${xOf(i + 1)}`).join('')}V${height}H0Z`;
  const dashed = ceilingTops && `M${start} ${floor}${ceilingTops.map((y, i) => `V${y}H${start + step * (i + 1)}`).join('')}`;
  const hasHole = steps.some((s) => s.endBalance < 0);
  const nowTop = tops[0] ?? floor;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block h-auto w-full bg-sky font-sans">
      <path data-terrain d={terrain} fill={PLUM} />
      {hasHole && (
        <>
          <line x1="0" x2={width} y1={floor} y2={floor} stroke={PLUM} strokeWidth="1.6" strokeDasharray="1.6 5" strokeLinecap="round" />
          {floorTextX !== null && <text x={floorTextX} y={floor - 6 * scale} fontSize={12 * scale} fill={PLUM} stroke={SKY} strokeWidth="4" paintOrder="stroke">chão, R$ 0</text>}
        </>
      )}
      {dashed !== null && <path data-scenario d={dashed} fill="none" stroke={LIGHT} strokeWidth="1.5" strokeDasharray="4 4" />}
      {placed.map((m) => (
        <g key={m.text}>
          {m.lineEnd > m.textY + 6 * scale && <path d={`M${m.x} ${m.textY + 6 * scale}V${m.lineEnd}`} stroke={PLUM} strokeWidth="1.5" />}
          <text x={m.textX} y={m.textY} fontSize={13.5 * scale} fontWeight="700" fill={PLUM} stroke={SKY} strokeWidth="4" paintOrder="stroke">{m.text}</text>
        </g>
      ))}
      {!wide && chosen !== undefined && <rect data-chosen x={xOf(chosen)} y={(tops[chosen] ?? 0) - 1} width={step} height="9" rx="4.5" fill={YELLOW} stroke={PLUM} strokeWidth="1.5" />}
      <circle cx={start + step / 2} cy={nowTop - amountRoom - 10 * scale} r={9 * scale} fill={YELLOW} stroke={PLUM} strokeWidth="1.5" />
      <text x={start + step / 2} y={nowTop - amountRoom - 23 * scale} textAnchor="middle" fontSize={12 * scale} fontWeight="700" fill={PLUM} stroke={SKY} strokeWidth="4" paintOrder="stroke">hoje</text>
      {steps.map((s, i) => (
        <g key={s.referenceMonth}>
          <text x={start + step * (i + 0.5)} y={height - 12 * scale} textAnchor="middle" fontSize={wide ? 18 : 11.5} fill="#FFFFFF">{shortMonth(s.referenceMonth)}</text>
          {amounts[i] !== undefined && (
            <text
              x={start + step * (i + 0.5)} y={(tops[i] ?? 0) - 12} textAnchor="middle" fontSize={amountSize} fontWeight={markOf(s.referenceMonth, marks) === null ? 400 : 700}
              fill={s.endBalance < 0 ? RED : PLUM} stroke={SKY} strokeWidth="4" paintOrder="stroke"
            >
              {amounts[i]}
            </text>
          )}
          {/* A shortcut for the finger: the arrows and the table do the same by keyboard. */}
          <rect data-step={s.referenceMonth} x={xOf(i)} y="0" width={step} height={height} fill="transparent" className="cursor-pointer" onClick={() => onSelect(s.referenceMonth)} />
        </g>
      ))}
    </svg>
  );
}
