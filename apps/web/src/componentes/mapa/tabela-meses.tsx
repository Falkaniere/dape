import { formatarBR, mesPorExtenso } from '@dape/core';
import type { Degrau } from '@dape/core';

export function TabelaMeses({ degraus }: { degraus: readonly Degrau[] }) {
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">Mês a mês</caption>
      <thead>
        <tr><th scope="col">Mês</th><th scope="col">Entra</th><th scope="col">Contas</th><th scope="col">Caixa</th><th scope="col">Posição</th></tr>
      </thead>
      <tbody>
        {degraus.slice(0, 24).map((d) => (
          <tr key={d.competencia}>
            <th scope="row">{mesPorExtenso(d.competencia)}</th>
            <td>{formatarBR(d.entradas)}</td>
            <td>{formatarBR((d.compromissos + d.faturasPagas + d.outrasSaidas) as never)}</td>
            <td>{formatarBR(d.caixaFimMes)}</td>
            <td>{formatarBR(d.posicaoFimMes)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
