import { formatBrl, monthInWords } from '@dape/core';
import type { Step } from '@dape/core';

export function MonthsTable({ steps }: { steps: readonly Step[] }) {
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">Mês a mês</caption>
      <thead>
        <tr><th scope="col">Mês</th><th scope="col">Entra</th><th scope="col">Contas</th><th scope="col">Caixa</th><th scope="col">Posição</th></tr>
      </thead>
      <tbody>
        {steps.slice(0, 24).map((d) => (
          <tr key={d.referenceMonth}>
            <th scope="row">{monthInWords(d.referenceMonth)}</th>
            <td>{formatBrl(d.inflows)}</td>
            <td>{formatBrl((d.bills + d.paidStatements + d.otherOutflows) as never)}</td>
            <td>{formatBrl(d.monthEndCash)}</td>
            <td>{formatBrl(d.monthEndPosition)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
