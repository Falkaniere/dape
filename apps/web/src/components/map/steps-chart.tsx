import { formatBrl, monthInWords } from '@dape/core';
import type { Step } from '@dape/core';

const WIDTH = 320;
const HEIGHT = 180;
const MARGIN = 24;
const MAX_STEPS = 24;

/** Step chart (`stepAfter`) in hand-made SVG: one step per month, the zero line is "the floor". */
export function StepsChart({ steps }: { steps: readonly Step[] }) {
  const shown = steps.slice(0, MAX_STEPS);
  if (shown.length === 0) return null;
  const amounts = shown.map((d) => d.monthEndPosition as number);
  const min = Math.min(0, ...amounts);
  const max = Math.max(0, ...amounts);
  const range = max - min || 1;
  const width = (WIDTH - 2 * MARGIN) / shown.length;
  const y = (v: number) => MARGIN + (HEIGHT - 2 * MARGIN) * (1 - (v - min) / range);
  const floor = y(0);

  const path = shown
    .map((d, i) => {
      const x = MARGIN + i * width;
      return `${i === 0 ? 'M' : 'L'}${x},${y(d.monthEndPosition)} L${x + width},${y(d.monthEndPosition)}`;
    })
    .join(' ');

  return (
    <figure>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Posição mês a mês, em degraus" className="w-full">
        <line x1={MARGIN} x2={WIDTH - MARGIN} y1={floor} y2={floor} stroke="var(--cor-texto-2)" strokeDasharray="4 3" />
        <text x={WIDTH - MARGIN} y={floor - 4} textAnchor="end" fontSize="10" fill="var(--cor-texto-2)">o chão</text>
        <path d={path} fill="none" stroke="var(--cor-texto)" strokeWidth="2" />
        {shown.map((d, i) => (
          <rect
            key={d.referenceMonth} data-step={d.referenceMonth} x={MARGIN + i * width} width={width} y={Math.min(floor, y(d.monthEndPosition))}
            height={Math.abs(y(d.monthEndPosition) - floor)} fill={d.monthEndPosition >= 0 ? 'var(--cor-destaque)' : 'rgba(58,29,40,0.15)'}
          >
            <title>{`${monthInWords(d.referenceMonth)}: ${formatBrl(d.monthEndPosition)}`}</title>
          </rect>
        ))}
      </svg>
      <figcaption className="text-sm text-[var(--cor-texto-2)]">Quanto falta para o chão, mês a mês.</figcaption>
    </figure>
  );
}
