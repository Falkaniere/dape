'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { centavos, gastoDiarioParaData, projetar, somarMeses, competenciaDe } from '@dape/core';
import type { Centavos, Competencia, DataCivil, Projecao, Snapshot } from '@dape/core';
import { Botao } from '../botao';
import { AlertasMes } from './alertas-mes';
import { CabecalhoSaida } from './cabecalho-saida';
import { ControleModo } from './controle-modo';
import type { ModoDoMapa } from './controle-modo';
import { EscolhaSobra } from './escolha-sobra';
import type { EstrategiaDaSobra } from './escolha-sobra';
import { GastoPorDia } from './gasto-por-dia';
import { GraficoDegraus } from './grafico-degraus';
import { TabelaMeses } from './tabela-meses';

interface Props {
  snapshot: Snapshot;
  hoje: DataCivil;
  gastoDiarioInicial: Centavos;
  estrategiaInicial: EstrategiaDaSobra;
  enviar?: typeof fetch;
}

/**
 * Mapa. A simulação (controle deslizante e modos) roda NO NAVEGADOR com `@dape/core`, só leitura: mexer nos
 * controles nunca grava. Só o botão "Guardar este ritmo" escreve (as preferências).
 */
export function PainelDoMapa({ snapshot, hoje, gastoDiarioInicial, estrategiaInicial, enviar = (...a) => fetch(...a) }: Props) {
  const [modo, setModo] = useState<ModoDoMapa>('gasto');
  const [gasto, setGasto] = useState<Centavos>(gastoDiarioInicial);
  const [alvo, setAlvo] = useState<Competencia>(somarMeses(competenciaDe(hoje), 6));
  const [estrategia, setEstrategia] = useState<EstrategiaDaSobra>(estrategiaInicial);
  const [guardado, setGuardado] = useState<string | null>(null);

  const { projecao, gastoNoModoData, alvoImpossivel } = useMemo(() => {
    const base = { estrategiaSobra: estrategia };
    if (modo === 'data') {
      const r = gastoDiarioParaData(snapshot, hoje, alvo, base);
      const g = r.ok && r.valor !== null ? r.valor : centavos(0);
      return { projecao: projetar(snapshot, hoje, { ...base, gastoDiario: g }), gastoNoModoData: r.ok ? r.valor : null, alvoImpossivel: r.ok && r.valor === null };
    }
    return { projecao: projetar(snapshot, hoje, { ...base, gastoDiario: gasto }) as Projecao, gastoNoModoData: null, alvoImpossivel: false };
  }, [snapshot, hoje, modo, gasto, alvo, estrategia]);

  const gastoMostrado = modo === 'data' ? (gastoNoModoData ?? centavos(0)) : gasto;

  async function guardar() {
    const r = await enviar('/api/mapa/preferencias', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: crypto.randomUUID(), gasto_diario_texto: String(Math.round(gastoMostrado / 100)), estrategia_sobra: estrategia }),
    });
    setGuardado(r.ok ? 'Guardei esse ritmo.' : 'Não deu para guardar agora.');
  }

  const completa = projecao.tipo === 'completa';

  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(360px,460px)_1fr]">
      <div className="flex flex-col bg-ceu">
        <div className="flex flex-col gap-3 px-6 pt-14 lg:pt-6">
          <CabecalhoSaida projecao={projecao} />
          {alvoImpossivel && <p role="alert" className="rounded-xl bg-white px-4 py-3">Nem sem gastar nada dá para sair até esse mês. Escolha um mês mais longe.</p>}
        </div>
        {completa ? <GraficoDegraus degraus={projecao.degraus} mesSaida={projecao.mesSaida} /> : <div className="h-6" />}
        <div className="-mt-px flex flex-1 flex-col gap-6 bg-ameixa px-6 pt-3 pb-8 text-white">
          <GastoPorDia valor={gastoMostrado} aoMudar={setGasto} desabilitado={modo === 'data'} />
          {completa && <AlertasMes degraus={projecao.degraus} />}
          <ControleModo modo={modo} aoMudarModo={setModo} alvo={alvo} aoMudarAlvo={setAlvo} hoje={hoje} />
          <EscolhaSobra valor={estrategia} aoMudar={setEstrategia} />
          <Botao type="button" className="h-[52px] text-lg" onClick={() => void guardar()}>Guardar este ritmo</Botao>
          {guardado !== null && <p role="status" className="text-ameixa-suave">{guardado}</p>}
        </div>
      </div>
      <aside className="flex flex-col gap-4 bg-nevoa px-6 py-7 lg:px-8">
        {completa && (
          <>
            <h3 className="m-0 font-titulo text-[22px] font-bold">Mês a mês</h3>
            <TabelaMeses degraus={projecao.degraus} />
          </>
        )}
        <Link href="/conversa" className="hidden min-h-11 items-center self-start font-bold text-ameixa underline underline-offset-4 lg:flex">Abrir a conversa</Link>
      </aside>
    </div>
  );
}
