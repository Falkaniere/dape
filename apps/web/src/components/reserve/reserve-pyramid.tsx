import { formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';
import type { ReserveGoal } from '@/server/use-cases/get-reserve';

const CENTRO = 195;
/** The design's layers (docs/screens/reserve.dc.html), from the bottom (1 month) to the top (3 months). */
const LAYERS = {
  1: { path: 'M44 144H346L360 206H30Z', outline: 'M44 145H346L359 205H31Z', y: 144, cor: '#114D35' },
  2: { path: 'M76 78H314L328 140H62Z', outline: 'M76 79H314L327 139H63Z', y: 78, cor: '#1B6B4A' },
  3: { path: 'M108 12H282L296 74H94Z', outline: 'M108 13H282L295 73H95Z', y: 12, cor: '#2E7F5C' },
} as const;

const accountsMonths = (m: ReserveGoal['months']) => `${m} ${m === 1 ? 'mês' : 'meses'} de contas`;

/** Reserve in layers over the floor: a full layer in green; the missing one is only a dashed outline. The floor strip says how much is in the reserve accounts. */
export function ReservePyramid({ goals, saved }: { goals: readonly ReserveGoal[]; saved: Cents | null }) {
  if (goals.length === 0) return null;
  const description = goals.map((m) => `${accountsMonths(m.months)}, ${formatBrl(m.amount)}${m.reached ? ', já tem' : ''}`).join('; ');
  const title = goals.some((m) => m.reached) ? 'Reserva em camadas' : 'Metas da reserva, ainda vazias';
  const savedText = `Na reserva: ${saved === null ? 'saldo não informado' : formatBrl(saved)}`;
  return (
    <svg viewBox="0 0 390 236" role="img" aria-label={`${title}: ${description}. ${savedText}`} className="block h-auto w-full max-w-[390px] font-sans">
      {goals.map((m) => {
        const c = LAYERS[m.months];
        return (
          <g key={m.months} data-layer={m.months} data-y={c.y}>
            {m.reached
              ? <path d={c.path} fill={c.cor} />
              : <path d={c.outline} fill="#E3EFF8" stroke="#1B6B4A" strokeWidth="2" strokeDasharray="7 5" strokeLinejoin="round" />}
            <text x={CENTRO} y={c.y + 27} textAnchor="middle" fontSize="17" fontWeight="700" fill={m.reached ? '#FFFFFF' : '#1B6B4A'}>{formatBrl(m.amount)}</text>
            <text x={CENTRO} y={c.y + 47} textAnchor="middle" fontSize="14" fill={m.reached ? '#FFFFFF' : '#3A1D28'}>{`${accountsMonths(m.months)}${m.reached ? ' · já tem' : ''}`}</text>
          </g>
        );
      })}
      <path d="M0 210H390V236H0Z" fill="#3A1D28" />
      <text x="24" y="229" fontSize="14" fill="#FFFFFF">{savedText}</text>
    </svg>
  );
}
