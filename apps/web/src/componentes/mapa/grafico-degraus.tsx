import { formatarBR, mesPorExtenso } from '@dape/core';
import type { Degrau } from '@dape/core';

const LARGURA = 320;
const ALTURA = 180;
const MARGEM = 24;
const MAXIMO_DE_DEGRAUS = 24;

/** Gráfico em degraus (`stepAfter`) em SVG feito à mão: um degrau por mês, a linha do zero é "o chão". */
export function GraficoDegraus({ degraus }: { degraus: readonly Degrau[] }) {
  const mostrados = degraus.slice(0, MAXIMO_DE_DEGRAUS);
  if (mostrados.length === 0) return null;
  const valores = mostrados.map((d) => d.posicaoFimMes as number);
  const minimo = Math.min(0, ...valores);
  const maximo = Math.max(0, ...valores);
  const faixa = maximo - minimo || 1;
  const largura = (LARGURA - 2 * MARGEM) / mostrados.length;
  const y = (v: number) => MARGEM + (ALTURA - 2 * MARGEM) * (1 - (v - minimo) / faixa);
  const chao = y(0);

  const caminho = mostrados
    .map((d, i) => {
      const x = MARGEM + i * largura;
      return `${i === 0 ? 'M' : 'L'}${x},${y(d.posicaoFimMes)} L${x + largura},${y(d.posicaoFimMes)}`;
    })
    .join(' ');

  return (
    <figure>
      <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label="Posição mês a mês, em degraus" className="w-full">
        <line x1={MARGEM} x2={LARGURA - MARGEM} y1={chao} y2={chao} stroke="var(--cor-texto-2)" strokeDasharray="4 3" />
        <text x={LARGURA - MARGEM} y={chao - 4} textAnchor="end" fontSize="10" fill="var(--cor-texto-2)">o chão</text>
        <path d={caminho} fill="none" stroke="var(--cor-texto)" strokeWidth="2" />
        {mostrados.map((d, i) => (
          <rect
            key={d.competencia} data-degrau={d.competencia} x={MARGEM + i * largura} width={largura} y={Math.min(chao, y(d.posicaoFimMes))}
            height={Math.abs(y(d.posicaoFimMes) - chao)} fill={d.posicaoFimMes >= 0 ? 'var(--cor-destaque)' : 'rgba(58,29,40,0.15)'}
          >
            <title>{`${mesPorExtenso(d.competencia)}: ${formatarBR(d.posicaoFimMes)}`}</title>
          </rect>
        ))}
      </svg>
      <figcaption className="text-sm text-[var(--cor-texto-2)]">Quanto falta para o chão, mês a mês.</figcaption>
    </figure>
  );
}
