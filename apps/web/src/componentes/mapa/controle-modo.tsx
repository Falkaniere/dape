import { mesPorExtenso, somarMeses } from '@dape/core';
import type { Competencia, DataCivil } from '@dape/core';
import { competenciaDe } from '@dape/core';

export type ModoDoMapa = 'gasto' | 'data';

interface Props {
  modo: ModoDoMapa;
  aoMudarModo: (m: ModoDoMapa) => void;
  alvo: Competencia;
  aoMudarAlvo: (c: Competencia) => void;
  hoje: DataCivil;
}

/** Modo A: gasto → mês de saída. Modo B: mês de saída → gasto. */
export function ControleModo({ modo, aoMudarModo, alvo, aoMudarAlvo, hoje }: Props) {
  const opcoes = Array.from({ length: 36 }, (_, k) => somarMeses(competenciaDe(hoje), k));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-bold">Como você quer olhar?</legend>
      <label className="flex min-h-11 items-center gap-2">
        <input type="radio" name="modo" checked={modo === 'gasto'} onChange={() => aoMudarModo('gasto')} /> Quanto gasto por dia → quando saio
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="radio" name="modo" checked={modo === 'data'} onChange={() => aoMudarModo('data')} /> Quando quero sair → quanto posso gastar por dia
      </label>
      {modo === 'data' && (
        <>
          <label htmlFor="alvo">Quero sair até</label>
          <select id="alvo" value={alvo} onChange={(e) => aoMudarAlvo(e.target.value as Competencia)} className="min-h-11">
            {opcoes.map((c) => <option key={c} value={c}>{mesPorExtenso(c)}</option>)}
          </select>
        </>
      )}
    </fieldset>
  );
}
