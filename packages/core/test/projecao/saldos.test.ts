import { describe, expect, it } from 'vitest';
import { feriadosBancariosNacionais } from '../../src/calendario/feriados.js';
import { movimentosDeCaixa } from '../../src/projecao/efeitos.js';
import { saldoDaConta, saldoDaDivida } from '../../src/projecao/saldos.js';
import { contaCorrente, d, lanc, R, snapshotVazio } from './helpers.js';

const feriados = (ano: number) => feriadosBancariosNacionais(ano);

describe('saldoDaConta', () => {
  it('âncora + movimentos posteriores', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente());
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2026-12-31'), valor: R(50000) });
    s.lancamentos.push(lanc('r', { tipo: 'receita', valor: R(520000), contaId: 'cc', data: d('2027-01-05') }));
    s.lancamentos.push(lanc('a', { tipo: 'despesa', valor: R(8490), contaId: 'cc', data: d('2027-01-06') }));
    const mov = movimentosDeCaixa(s, d('2020-01-01'), d('2030-01-01'), feriados);
    expect(saldoDaConta(s, 'cc', d('2027-01-31'), mov)).toEqual({ ok: true, valor: 561510 });
  });

  it('ignora movimentos até a data da âncora (já embutidos nela)', () => {
    const s = snapshotVazio();
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2027-01-10'), valor: R(1000) });
    s.lancamentos.push(lanc('a', { tipo: 'despesa', valor: R(999), contaId: 'cc', data: d('2027-01-10') }));
    const mov = movimentosDeCaixa(s, d('2020-01-01'), d('2030-01-01'), feriados);
    expect(saldoDaConta(s, 'cc', d('2027-01-31'), mov)).toEqual({ ok: true, valor: 1000 });
  });

  it('usa a última âncora ≤ ate', () => {
    const s = snapshotVazio();
    s.saldosInformados.push(
      { contaId: 'cc', dividaId: null, data: d('2027-01-01'), valor: R(100) },
      { contaId: 'cc', dividaId: null, data: d('2027-02-01'), valor: R(900) },
    );
    expect(saldoDaConta(s, 'cc', d('2027-01-15'), [])).toEqual({ ok: true, valor: 100 });
    expect(saldoDaConta(s, 'cc', d('2027-02-15'), [])).toEqual({ ok: true, valor: 900 });
  });

  it('conta sem âncora → sem_ancora', () => {
    expect(saldoDaConta(snapshotVazio(), 'cc', d('2027-01-31'), [])).toEqual({ ok: false, erro: 'sem_ancora' });
  });

  it('âncora posterior à data pedida não vale', () => {
    const s = snapshotVazio();
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2027-02-01'), valor: R(900) });
    expect(saldoDaConta(s, 'cc', d('2027-01-15'), [])).toEqual({ ok: false, erro: 'sem_ancora' });
  });
});

describe('saldoDaDivida', () => {
  it('âncora menos pagamentos posteriores', () => {
    const s = snapshotVazio();
    s.saldosInformados.push({ contaId: null, dividaId: 'rot', data: d('2027-02-28'), valor: R(300000) });
    s.lancamentos.push(lanc('p1', { tipo: 'pagamento_divida', valor: R(30000), contaId: 'cc', dividaId: 'rot', data: d('2027-03-15') }));
    s.lancamentos.push(lanc('p0', { tipo: 'pagamento_divida', valor: R(99999), contaId: 'cc', dividaId: 'rot', data: d('2027-02-20') }));
    expect(saldoDaDivida(s, 'rot', d('2027-03-31'))).toEqual({ ok: true, valor: 270000 });
    expect(saldoDaDivida(s, 'rot', d('2027-03-01'))).toEqual({ ok: true, valor: 300000 });
  });
  it('sem âncora', () => {
    expect(saldoDaDivida(snapshotVazio(), 'rot', d('2027-03-31'))).toEqual({ ok: false, erro: 'sem_ancora' });
  });
});
