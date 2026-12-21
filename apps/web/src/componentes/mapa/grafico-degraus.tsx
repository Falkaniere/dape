import { formatarBR, mesPorExtenso } from '@dape/core';
import type { Competencia, Degrau } from '@dape/core';
import { mesCheio, mesCurto } from '../meses';

const LARGURA = 390;
const ALTURA = 300;
const INICIO = 38; // o chão antes do buraco, à esquerda
const TOPO = 64; // espaço para a bandeira acima do degrau mais alto
const BASE = 250; // degrau mais baixo; abaixo dele fica a faixa dos meses
const MAXIMO_DE_DEGRAUS = 12;
const AMEIXA = '#3A1D28';
const AMARELO = '#FFC02E';

interface Props {
  degraus: readonly Degrau[];
  mesSaida?: Competencia | null;
}

/**
 * Gráfico em degraus (docs/telas/Mapa.dc.html): o terreno ameixa é a posição de cada mês (`stepAfter`); abaixo da
 * linha tracejada ("o chão") é o buraco. O ponto amarelo é o mês atual e a bandeira, o mês de saída.
 */
export function GraficoDegraus({ degraus, mesSaida = null }: Props) {
  const mostrados = degraus.slice(0, MAXIMO_DE_DEGRAUS);
  if (mostrados.length === 0) return null;
  const valores = mostrados.map((d) => d.posicaoFimMes as number);
  const minimo = Math.min(0, ...valores);
  const maximo = Math.max(0, ...valores);
  const faixa = maximo - minimo || 1;
  const passo = (LARGURA - INICIO) / mostrados.length;
  const y = (v: number) => TOPO + (BASE - TOPO) * ((maximo - v) / faixa);
  const xDe = (i: number) => INICIO + i * passo;
  const chao = y(0);
  const primeiroAcima = valores.findIndex((v) => v >= 0);
  const fimDaLinha = primeiroAcima <= 0 ? LARGURA : xDe(primeiroAcima);
  const terreno = `M0 ${chao} H${INICIO} ${valores.map((v, i) => `V${y(v)} H${xDe(i + 1)}`).join(' ')} V${ALTURA} H0 Z`;
  const iSaida = mesSaida === null ? -1 : mostrados.findIndex((d) => d.competencia === mesSaida);
  const tamanhoDoMes = mostrados.length > 9 ? 11 : 13;

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label="Posição mês a mês, em degraus" className="block h-auto w-full font-sans">
        <line x1={INICIO} x2={fimDaLinha} y1={chao} y2={chao} stroke={AMEIXA} strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
        <path data-terreno d={terreno} fill={AMEIXA} />
        <text x={INICIO + 8} y={chao - 10} fontSize="14" fill={AMEIXA}>o chão</text>
        <circle cx={xDe(0) + passo / 2} cy={y(valores[0] as number) - 11} r="9" fill={AMARELO} />
        {mostrados.map((d, i) => (
          <rect
            key={d.competencia} data-degrau={d.competencia} x={xDe(i)} width={passo} y={Math.min(chao, y(d.posicaoFimMes))}
            height={Math.abs(y(d.posicaoFimMes) - chao)} fill="transparent"
          >
            <title>{`${mesPorExtenso(d.competencia)}: ${formatarBR(d.posicaoFimMes)}`}</title>
          </rect>
        ))}
        {mostrados.map((d, i) => (
          <text key={`rotulo-${d.competencia}`} x={xDe(i) + passo / 2} y={ALTURA - 8} textAnchor="middle" fontSize={tamanhoDoMes} fill={i === 0 ? AMARELO : '#FFFFFF'}>
            {mesCurto(d.competencia)}
          </text>
        ))}
        {iSaida >= 0 && <Bandeira x={xDe(iSaida) + passo / 2} y={y(valores[iSaida] as number)} degrau={mostrados[iSaida] as Degrau} />}
      </svg>
      <figcaption className="sr-only">Quanto falta para o chão, mês a mês.</figcaption>
    </figure>
  );
}

const LARGURA_ETIQUETA = 104;

/** Bandeira do mês de saída: a etiqueta branca fica legível mesmo quando cobre os degraus seguintes. */
function Bandeira({ x, y, degrau }: { x: number; y: number; degrau: Degrau }) {
  const topo = y - 56;
  const cabeAEsquerda = x - 30 - LARGURA_ETIQUETA >= 0;
  const xEtiqueta = cabeAEsquerda ? x - 30 - LARGURA_ETIQUETA : Math.min(x + 30, LARGURA - LARGURA_ETIQUETA - 2);
  const valor = degrau.posicaoFimMes > 0 ? `+${formatarBR(degrau.posicaoFimMes)}` : formatarBR(degrau.posicaoFimMes);
  const ponta = cabeAEsquerda ? -26 : 26;
  return (
    <g data-bandeira>
      <path d={`M${x} ${y}V${topo}`} stroke={AMEIXA} strokeWidth="3" />
      <path d={`M${x} ${topo}L${x + ponta} ${topo + 10}L${x} ${topo + 20}Z`} fill={AMARELO} />
      <rect x={xEtiqueta} y={topo - 6} width={LARGURA_ETIQUETA} height="46" rx="8" fill="#FFFFFF" />
      <text x={xEtiqueta + 10} y={topo + 11} fontSize="13" fill={AMEIXA}>{mesCheio(degrau.competencia)}</text>
      <text x={xEtiqueta + 10} y={topo + 31} fontSize="15" fontWeight="700" fill={AMEIXA}>{valor}</text>
    </g>
  );
}
