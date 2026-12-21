import { formatBrl } from '@dape/core';
import type { ReserveGoal } from '@/server/use-cases/get-reserve';

const CENTRO = 195;
/** The design's layers (docs/screens/reserve.dc.html), from the bottom (1 month) to the top (3 months). */
const LAYERS = {
  1: { path: 'M44 144H346L360 206H30Z', y: 144, cor: '#114D35' },
  2: { path: 'M76 78H314L328 140H62Z', y: 78, cor: '#1B6B4A' },
  3: { path: 'M108 12H282L296 74H94Z', y: 12, cor: '#2E7F5C' },
} as const;

const accountsMonths = (m: ReserveGoal['months']) => `${m} ${m === 1 ? 'mês' : 'meses'} de contas`;

/** Reserve in layers over the floor: a full layer in green; the missing one is only a dashed outline. */
export function ReservePyramid({ goals }: { goals: readonly ReserveGoal[] }) {
  if (goals.length === 0) return null;
  const description = goals.map((m) => `${accountsMonths(m.months)}, ${formatBrl(m.amount)}${m.reached ? ', já tem' : ''}`).join('; ');
  return (
    <svg viewBox="0 0 390 236" role="img" aria-label={`Reserva em camadas: ${description}`} className="block h-auto w-full max-w-[390px] font-sans">
      {goals.map((m) => {
        const c = LAYERS[m.months];
        const corText = m.reached ? '#FFFFFF' : '#114D35';
        return (
          <g key={m.months} data-layer={m.months} data-y={c.y}>
            <path d={c.path} fill={m.reached ? c.cor : '#E3EFF8'} stroke={c.cor} strokeWidth={m.reached ? 0 : 2} strokeDasharray={m.reached ? undefined : '5 4'} />
            <text x={CENTRO} y={c.y + 27} textAnchor="middle" fontSize="17" fontWeight="700" fill={corText}>{formatBrl(m.amount)}</text>
            <text x={CENTRO} y={c.y + 47} textAnchor="middle" fontSize="14" fill={corText}>{`${accountsMonths(m.months)}${m.reached ? ' · já tem' : ''}`}</text>
          </g>
        );
      })}
      <path d="M0 210H390V236H0Z" fill="#3A1D28" />
    </svg>
  );
}
