import { formatarBR } from '@dape/core';
import type { MetaDeReserva } from '@/server/casos-de-uso/obter-reserva';

const CENTRO = 195;
/** Camadas do design (docs/telas/Reserva.dc.html), de baixo (1 mês) para cima (3 meses). */
const CAMADAS = {
  1: { caminho: 'M44 144H346L360 206H30Z', y: 144, cor: '#114D35' },
  2: { caminho: 'M76 78H314L328 140H62Z', y: 78, cor: '#1B6B4A' },
  3: { caminho: 'M108 12H282L296 74H94Z', y: 12, cor: '#2E7F5C' },
} as const;

const mesesDeContas = (m: MetaDeReserva['meses']) => `${m} ${m === 1 ? 'mês' : 'meses'} de contas`;

/** Reserva em camadas sobre o chão: camada cheia em verde; a que falta, só o contorno tracejado. */
export function PiramideReserva({ metas }: { metas: readonly MetaDeReserva[] }) {
  if (metas.length === 0) return null;
  const descricao = metas.map((m) => `${mesesDeContas(m.meses)}, ${formatarBR(m.valor)}${m.atingida ? ', já tem' : ''}`).join('; ');
  return (
    <svg viewBox="0 0 390 236" role="img" aria-label={`Reserva em camadas: ${descricao}`} className="block h-auto w-full max-w-[390px] font-sans">
      {metas.map((m) => {
        const c = CAMADAS[m.meses];
        const corDoTexto = m.atingida ? '#FFFFFF' : '#114D35';
        return (
          <g key={m.meses} data-camada={m.meses} data-y={c.y}>
            <path d={c.caminho} fill={m.atingida ? c.cor : '#E3EFF8'} stroke={c.cor} strokeWidth={m.atingida ? 0 : 2} strokeDasharray={m.atingida ? undefined : '5 4'} />
            <text x={CENTRO} y={c.y + 27} textAnchor="middle" fontSize="17" fontWeight="700" fill={corDoTexto}>{formatarBR(m.valor)}</text>
            <text x={CENTRO} y={c.y + 47} textAnchor="middle" fontSize="14" fill={corDoTexto}>{`${mesesDeContas(m.meses)}${m.atingida ? ' · já tem' : ''}`}</text>
          </g>
        );
      })}
      <path d="M0 210H390V236H0Z" fill="#3A1D28" />
    </svg>
  );
}
