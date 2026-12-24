import { formatBrl, monthInWords } from '@dape/core';
import type { ReferenceMonth, Step } from '@dape/core';
import { fullMonth, shortMonth } from '../months';

const WIDTH = 390;
const HEIGHT = 300;
const START = 38; // the floor before the hole, on the left
const TOPO = 64; // room for the flag above the highest step
const BASE = 250; // lowest step; below it sits the months strip
const MAX_STEPS = 12;
const LABEL_WIDTH = 124; // "−R$ 4.300,00" in bold, with slack
const LABEL_HEIGHT = 52; // the two label lines below the floor line
const AMEIXA = '#3A1D28';
const AMARELO = '#FFC02E';

interface Props {
  steps: readonly Step[];
  exitMonth?: ReferenceMonth | null;
}

/**
 * Step chart (docs/screens/map.dc.html): the plum terrain is each month's position (`stepAfter`); below the
 * dashed line ("o chão") is the hole. The yellow dot is the current month and the flag is the exit month.
 */
export function StepsChart({ steps, exitMonth = null }: Props) {
  const shown = steps.slice(0, MAX_STEPS);
  if (shown.length === 0) return null;
  const amounts = shown.map((d) => d.monthEndPosition as number);
  const min = Math.min(0, ...amounts);
  const max = Math.max(0, ...amounts);
  const range = max - min || 1;
  const step = (WIDTH - START) / shown.length;
  const y = (v: number) => TOPO + (BASE - TOPO) * ((max - v) / range);
  const xOf = (i: number) => START + i * step;
  const floor = y(0);
  const firstAcima = amounts.findIndex((v) => v >= 0);
  const lineEnd = firstAcima <= 0 ? WIDTH : xOf(firstAcima);
  const terreno = `M0 ${floor} H${START} ${amounts.map((v, i) => `V${y(v)} H${xOf(i + 1)}`).join(' ')} V${HEIGHT} H0 Z`;
  const iOutput = exitMonth === null ? -1 : shown.findIndex((d) => d.referenceMonth === exitMonth);
  const underLabel = amounts.filter((_, i) => xOf(i) < START + LABEL_WIDTH);
  const labelFits = Math.min(...underLabel.map(y)) > floor + LABEL_HEIGHT;
  const dotX = xOf(0) + step / 2;
  const dotY = y(amounts[0] as number) - 11;
  const monthSize = shown.length > 9 ? 11 : 13;

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Posição mês a mês, em degraus" className="block h-auto w-full font-sans">
        <line x1={START} x2={lineEnd} y1={floor} y2={floor} stroke={AMEIXA} strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
        <path data-terreno d={terreno} fill={AMEIXA} />
        <text x={START + 8} y={floor - 10} fontSize="14" fill={AMEIXA}>o chão</text>
        {labelFits && <CurrentPosition floor={floor} dotX={dotX} dotY={dotY} step={shown[0] as Step} />}
        <circle cx={dotX} cy={dotY} r="9" fill={AMARELO} />
        {shown.map((d, i) => (
          <rect
            key={d.referenceMonth} data-step={d.referenceMonth} x={xOf(i)} width={step} y={Math.min(floor, y(d.monthEndPosition))}
            height={Math.abs(y(d.monthEndPosition) - floor)} fill="transparent"
          >
            <title>{`${monthInWords(d.referenceMonth)}: ${formatBrl(d.monthEndPosition)}`}</title>
          </rect>
        ))}
        {shown.map((d, i) => (
          <text key={`rotulo-${d.referenceMonth}`} x={xOf(i) + step / 2} y={HEIGHT - 8} textAnchor="middle" fontSize={monthSize} fill={i === 0 ? AMARELO : '#FFFFFF'}>
            {shortMonth(d.referenceMonth)}
          </text>
        ))}
        {iOutput >= 0 && <Bandeira x={xOf(iOutput) + step / 2} y={y(amounts[iOutput] as number)} step={shown[iOutput] as Step} />}
      </svg>
      <figcaption className="sr-only">Quanto falta para o chão, mês a mês.</figcaption>
    </figure>
  );
}

/** This month's position, written in the empty part of the hole and tied to the yellow dot when there is distance between them. */
function CurrentPosition({ floor, dotX, dotY, step }: { floor: number; dotX: number; dotY: number; step: Step }) {
  const lineTop = floor + LABEL_HEIGHT;
  const lineBottom = dotY - 13;
  return (
    <g>
      <text x={START + 10} y={floor + 22} fontSize="14" fill={AMEIXA}>Este mês</text>
      <text x={START + 10} y={floor + 43} fontSize="17" fontWeight="700" fill={AMEIXA}>{formatBrl(step.monthEndPosition)}</text>
      {lineBottom - lineTop > 6 && <path d={`M${dotX} ${lineTop}V${lineBottom}`} stroke={AMEIXA} strokeWidth="2" />}
    </g>
  );
}

const WIDTH_ETIQUETA = 104;

/** Exit-month flag: the white label stays legible even when it covers the following steps. */
function Bandeira({ x, y, step }: { x: number; y: number; step: Step }) {
  const topo = y - 56;
  const cabeAEsquerda = x - 30 - WIDTH_ETIQUETA >= 0;
  const xEtiqueta = cabeAEsquerda ? x - 30 - WIDTH_ETIQUETA : Math.min(x + 30, WIDTH - WIDTH_ETIQUETA - 2);
  const amount = step.monthEndPosition > 0 ? `+${formatBrl(step.monthEndPosition)}` : formatBrl(step.monthEndPosition);
  const ponta = cabeAEsquerda ? -26 : 26;
  return (
    <g data-bandeira>
      <path d={`M${x} ${y}V${topo}`} stroke={AMEIXA} strokeWidth="3" />
      <path d={`M${x} ${topo}L${x + ponta} ${topo + 10}L${x} ${topo + 20}Z`} fill={AMARELO} />
      <rect x={xEtiqueta} y={topo - 6} width={WIDTH_ETIQUETA} height="46" rx="8" fill="#FFFFFF" />
      <text x={xEtiqueta + 10} y={topo + 11} fontSize="13" fill={AMEIXA}>{fullMonth(step.referenceMonth)}</text>
      <text x={xEtiqueta + 10} y={topo + 31} fontSize="15" fontWeight="700" fill={AMEIXA}>{amount}</text>
    </g>
  );
}
