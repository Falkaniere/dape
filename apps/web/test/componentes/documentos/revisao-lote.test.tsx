// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RevisaoLote } from '@/componentes/documentos/revisao-lote';
import type { LoteParaRevisar } from '@/componentes/documentos/revisao-lote';

const lote = (sobre: Partial<LoteParaRevisar> = {}): LoteParaRevisar => ({
  loteId: 'l1',
  conciliacao: { tipo: 'conciliado', total: 'R$ 294,40' },
  avisos: ['Documento lido em 2 faixas de páginas.'],
  itens: [
    { propostaId: 'p1', status: 'pendente', resumo: 'R$ 200,00 · POSTO · 22/02', efeitos: [], faltando: [], suspeitasDuplicata: [], marcadaPorPadrao: true },
    { propostaId: 'p2', status: 'pendente', resumo: 'R$ 84,90 · MERCADO · 20/02', efeitos: [], faltando: [], suspeitasDuplicata: ['Parece com "Mercado manual" de R$ 84,90 em 20/02/2027.'], marcadaPorPadrao: false },
    { propostaId: 'p3', status: 'precisa_de_dados', resumo: 'UBER', efeitos: [], faltando: [{ campo: 'valor', pergunta: 'Preciso do valor exato. Qual é, certinho?' }], suspeitasDuplicata: [], marcadaPorPadrao: false },
  ],
  ...sobre,
});
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });

describe('RevisaoLote', () => {
  it('duplicata e linha incompleta começam desmarcadas; a incompleta não pode ser marcada', () => {
    render(<RevisaoLote lote={lote()} />);
    expect(screen.getByRole('checkbox', { name: /POSTO/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /MERCADO/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /UBER/ })).toBeDisabled();
    expect(screen.getByText(/Parece com "Mercado manual"/)).toBeInTheDocument();
    expect(screen.getByText(/Preciso do valor exato/)).toBeInTheDocument();
  });

  it('mostra a conciliação: fecha, ou o aviso com a diferença vindo do servidor', () => {
    const a = render(<RevisaoLote lote={lote()} />);
    expect(screen.getByRole('status')).toHaveTextContent('fecha com o total do documento (R$ 294,40)');
    a.unmount();
    render(<RevisaoLote lote={lote({ conciliacao: { tipo: 'diferenca', total: 'R$ 300,00', soma: 'R$ 284,90', diferenca: 'R$ 15,10', aviso: 'A soma das linhas não fecha com o total do documento: faltam ou sobram R$ 15,10.' } })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('R$ 15,10');
  });

  it('"Confirmar selecionadas" manda só as marcadas; marcar a duplicata a inclui', async () => {
    const enviar = vi.fn<typeof fetch>(async () => json(200, { confirmadas: 2, descartadas: 1 }));
    const aoDecidir = vi.fn();
    const user = userEvent.setup();
    render(<RevisaoLote lote={lote()} enviar={enviar} aoDecidir={aoDecidir} />);
    await user.click(screen.getByRole('checkbox', { name: /MERCADO/ }));
    await user.click(screen.getByRole('button', { name: 'Confirmar selecionadas' }));
    const [url, init] = enviar.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/lotes/l1/decidir');
    expect(JSON.parse(init.body as string)).toEqual({ modo: 'selecionadas', ids: ['p1', 'p2'] });
    expect(await screen.findByRole('status')).toHaveTextContent('2 lançamento(s) anotado(s) e 1 descartado(s).');
    expect(aoDecidir).toHaveBeenCalledWith({ confirmadas: 2, descartadas: 1 });
  });

  it('"Confirmar todas" e "Descartar" mandam o modo certo; erro do servidor vira alerta', async () => {
    const enviar = vi.fn<typeof fetch>(async () => json(422, { erro: { mensagem: 'Escolha confirmar todas, confirmar selecionadas ou descartar.' } }));
    const user = userEvent.setup();
    render(<RevisaoLote lote={lote({ conciliacao: { tipo: 'sem_total' } })} enviar={enviar} />);
    await user.click(screen.getByRole('button', { name: 'Confirmar todas' }));
    expect(JSON.parse((enviar.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({ modo: 'todas' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha confirmar');
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(JSON.parse((enviar.mock.calls[1]?.[1] as RequestInit).body as string)).toEqual({ modo: 'descartar' });
  });

  it('sem nada marcado, "Confirmar selecionadas" fica desabilitado', () => {
    render(<RevisaoLote lote={lote({ itens: [{ propostaId: 'p2', status: 'pendente', resumo: 'X', efeitos: [], faltando: [], suspeitasDuplicata: ['dup'], marcadaPorPadrao: false }] })} />);
    expect(screen.getByRole('button', { name: 'Confirmar selecionadas' })).toBeDisabled();
  });
});
