import { formatarBR } from '@dape/core';
import type { Centavos } from '@dape/core';

/** Todo valor exibido passa por `formatarBR` (o número vem do core, nunca da IA). */
export function CartaoValor({ rotulo, centavos }: { rotulo: string; centavos: Centavos }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-sm text-[var(--cor-texto-2)]">{rotulo}</p>
      <p className="font-titulo text-2xl font-bold text-[var(--cor-texto)]">{formatarBR(centavos)}</p>
    </div>
  );
}
