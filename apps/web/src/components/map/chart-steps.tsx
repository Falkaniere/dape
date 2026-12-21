import { formatBR, monthBySpelledOut } from '@dape/core';
import type { Period, Step } from '@dape/core';
import { monthFull, monthShort } from '../months';

const Width = 390;
const Height = 300;
const Start = 38; // the floor before the hole, on the left
const Top = 64; // room for the flag above the highest step
const BASE = 250; // lowest step; below it is the month strip
const STEPS_MAX = 12;
const Plum = '#3A1D28';
const Yellow = '#FFC02E';

interface Props {
  steps: readonly Step[];
  exitMonth?: Period | null;
}

/**
 * Step chart (docs/telas/Mapa.dc.html): the plum terrain is each month's position (`stepAfter`); below the
 * dashed line ("o chão") is the hole. The yellow dot is the current month and the flag, the exit month.
 */
export function ChartSteps({ steps, exitMonth = null }: Props) {
  const shown = steps.slice(0, STEPS_MAX);
  if (shown.length === 0) return null;
  const values = shown.map((d) => d.positionEndMonth as number);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const range = max - min || 1;
  const step = (Width - Start) / shown.length;
  const y = (v: number) => Top + (BASE - Top) * ((max - v) / range);
  const xOf = (i: number) => Start + i * step;
  const floor = y(0);
  const firstAbove = values.findIndex((v) => v >= 0);
  const lineEnd = firstAbove <= 0 ? Width : xOf(firstAbove);
  const terrain = `M0 ${floor} H${Start} ${values.map((v, i) => `V${y(v)} H${xOf(i + 1)}`).join(' ')} V${Height} H0 Z`;
  const iOutput = exitMonth === null ? -1 : shown.findIndex((d) => d.period === exitMonth);
  const monthSize = shown.length > 9 ? 11 : 13;

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${Width} ${Height}`} role="img" aria-label="Posição mês a mês, em degraus" className="block h-auto w-full font-sans">
        <line x1={Start} x2={lineEnd} y1={floor} y2={floor} stroke={Plum} strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
        <path data-terrain d={terrain} fill={Plum} />
        <text x={Start + 8} y={floor - 10} fontSize="14" fill={Plum}>o chão</text>
        <circle cx={xOf(0) + step / 2} cy={y(values[0] as number) - 11} r="9" fill={Yellow} />
        {shown.map((d, i) => (
          <rect
            key={d.period} data-step={d.period} x={xOf(i)} width={step} y={Math.min(floor, y(d.positionEndMonth))}
            height={Math.abs(y(d.positionEndMonth) - floor)} fill="transparent"
          >
            <title>{`${monthBySpelledOut(d.period)}: ${formatBR(d.positionEndMonth)}`}</title>
          </rect>
        ))}
        {shown.map((d, i) => (
          <text key={`label${d.period}`} x={xOf(i) + step / 2} y={Height - 8} textAnchor="middle" fontSize={monthSize} fill={i === 0 ? Yellow : '#FFFFFF'}>
            {monthShort(d.period)}
          </text>
        ))}
        {iOutput >= 0 && <Flag x={xOf(iOutput) + step / 2} y={y(values[iOutput] as number)} step={shown[iOutput] as Step} />}
      </svg>
      <figcaption className="sr-only">Quanto falta para o chão, mês a mês.</figcaption>
    </figure>
  );
}

const WIDTH_TAG = 104;

/** Exit month flag: the white label stays readable even when it covers the following steps. */
function Flag({ x, y, step }: { x: number; y: number; step: Step }) {
  const top = y - 56;
  const fitsALeft = x - 30 - WIDTH_TAG >= 0;
  const xTag = fitsALeft ? x - 30 - WIDTH_TAG : Math.min(x + 30, Width - WIDTH_TAG - 2);
  const value = step.positionEndMonth > 0 ? `+${formatBR(step.positionEndMonth)}` : formatBR(step.positionEndMonth);
  const edge = fitsALeft ? -26 : 26;
  return (
    <g data-flag>
      <path d={`M${x} ${y}V${top}`} stroke={Plum} strokeWidth="3" />
      <path d={`M${x} ${top}L${x + edge} ${top + 10}L${x} ${top + 20}Z`} fill={Yellow} />
      <rect x={xTag} y={top - 6} width={WIDTH_TAG} height="46" rx="8" fill="#FFFFFF" />
      <text x={xTag + 10} y={top + 11} fontSize="13" fill={Plum}>{monthFull(step.period)}</text>
      <text x={xTag + 10} y={top + 31} fontSize="15" fontWeight="700" fill={Plum}>{value}</text>
    </g>
  );
}
