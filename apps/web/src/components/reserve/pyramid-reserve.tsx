import { formatBR } from '@dape/core';
import type { ReserveMeta } from '@/server/use-cases/get-reserve';

const Center = 195;
/** Design layers (docs/telas/Reserva.dc.html), from the bottom (1 month) to the top (3 months). */
const Layers = {
  1: { path: 'M44 144H346L360 206H30Z', y: 144, color: '#114D35' },
  2: { path: 'M76 78H314L328 140H62Z', y: 78, color: '#1B6B4A' },
  3: { path: 'M108 12H282L296 74H94Z', y: 12, color: '#2And7F5C' },
} as const;

const accountsMonths = (m: ReserveMeta['months']) => `${m} ${m === 1 ? 'mês' : 'meses'} de contas`;

/** Reserve in layers over the floor: full layer in green; the missing one, only a dashed outline. */
export function PyramidReserve({ goals }: { goals: readonly ReserveMeta[] }) {
  if (goals.length === 0) return null;
  const description = goals.map((m) => `${accountsMonths(m.months)}, ${formatBR(m.value)}${m.reached ? ', já tem' : ''}`).join('; ');
  return (
    <svg viewBox="0 0 390 236" role="img" aria-label={`Reserva em camadas: ${description}`} className="block h-auto w-full max-w-[390px] font-sans">
      {goals.map((m) => {
        const c = Layers[m.months];
        const textColor = m.reached ? '#FFFFFF' : '#114D35';
        return (
          <g key={m.months} data-layer={m.months} data-y={c.y}>
            <path d={c.path} fill={m.reached ? c.color : '#E3EFF8'} stroke={c.color} strokeWidth={m.reached ? 0 : 2} strokeDasharray={m.reached ? undefined : '5 4'} />
            <text x={Center} y={c.y + 27} textAnchor="middle" fontSize="17" fontWeight="700" fill={textColor}>{formatBR(m.value)}</text>
            <text x={Center} y={c.y + 47} textAnchor="middle" fontSize="14" fill={textColor}>{`${accountsMonths(m.months)}${m.reached ? ' · já tem' : ''}`}</text>
          </g>
        );
      })}
      <path d="M0 210H390V236H0Z" fill="#3A1D28" />
    </svg>
  );
}
