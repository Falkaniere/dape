import { centavos, formatarBR } from '@dape/core';
import type { Centavos } from '@dape/core';

const MAXIMO_EM_REAIS = 300;

/** Controle deslizante: só muda o estado local (a simulação roda no navegador, sem gravar nada). */
export function GastoPorDia({ valor, aoMudar, desabilitado = false }: { valor: Centavos; aoMudar: (c: Centavos) => void; desabilitado?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="gasto-por-dia" className="font-titulo text-[26px] leading-tight font-extrabold">Gasto por dia: {formatarBR(valor)}</label>
      <input
        id="gasto-por-dia" type="range" min={0} max={MAXIMO_EM_REAIS} step={1} value={Math.min(MAXIMO_EM_REAIS, Math.round(valor / 100))}
        disabled={desabilitado} onChange={(e) => aoMudar(centavos(Number(e.target.value) * 100))} className="min-h-11 w-full accent-destaque disabled:opacity-60"
      />
    </div>
  );
}
