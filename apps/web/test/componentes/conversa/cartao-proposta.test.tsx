// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { CartaoProposta } from '@/componentes/conversa/cartao-proposta';
import type { DadosDoCartao } from '@/componentes/conversa/cartao-proposta';

const cartao = (sobre: Partial<DadosDoCartao> = {}): DadosDoCartao => ({
  id: 'p1', status: 'pendente', lancamentoId: null, descricao: 'Mercado', valor: 'R$ 84,90', parcelas: 1, data: '05/01/2027', meio: 'Conta Itaú', ...sobre,
});
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' });
});

describe('CartaoProposta', () => {
  it('parcelado: o valor grande diz em quantas vezes', () => {
    render(<CartaoProposta cartao={cartao({ valor: 'R$ 1.800,00', parcelas: 10 })} />);
    expect(screen.getByText('R$ 1.800,00 em 10x')).toBeInTheDocument();
  });

  it('sem valor: avisa que falta o valor e não deixa confirmar', () => {
    render(<CartaoProposta cartao={cartao({ valor: null })} />);
    expect(screen.getByText('Falta o valor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeDisabled();
  });

  it('mostra descrição, valor, data e meio com os três caminhos', () => {
    render(<CartaoProposta cartao={cartao()} />);
    expect(screen.getByText('Mercado')).toBeInTheDocument();
    expect(screen.getByText('R$ 84,90')).toBeInTheDocument();
    expect(screen.getByText('05/01/2027 · Conta Itaú')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Corrigir' })).toHaveAttribute('href', '/contas');
  });

  it('"Está certo" confirma com Idempotency-Key e depois oferece Desfazer', async () => {
    const enviar = vi.fn<typeof fetch>(async () => json(201, { lancamento_id: 'L1' }));
    const aoMudar = vi.fn();
    const user = userEvent.setup();
    render(<CartaoProposta cartao={cartao()} enviar={enviar} aoMudar={aoMudar} />);
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    const [url, init] = enviar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/propostas/p1/confirmar');
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('chave-1');
    expect(await screen.findByText('Anotado.')).toBeInTheDocument();
    expect(aoMudar).toHaveBeenCalled();

    enviar.mockResolvedValueOnce(json(200, { ok: true }));
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(enviar.mock.calls[1]?.[0]).toBe('/api/lancamentos/L1/desfazer');
    expect(await screen.findByText(/Desfeito/)).toBeInTheDocument();
  });

  it('duplicata provável pede confirmação extra', async () => {
    const enviar = vi.fn<typeof fetch>(async () => json(409, { erro: { mensagem: 'x' }, suspeitas: ['Mercado 84,90 em 05/01.'] }));
    const user = userEvent.setup();
    render(<CartaoProposta cartao={cartao()} enviar={enviar} />);
    await user.click(screen.getByRole('button', { name: 'Está certo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Parece que isso já foi lançado');
    enviar.mockResolvedValueOnce(json(201, { lancamento_id: 'L2' }));
    await user.click(screen.getByRole('button', { name: 'Lançar mesmo assim' }));
    expect(JSON.parse((enviar.mock.calls[1]?.[1] as RequestInit).body as string)).toEqual({ confirmar_mesmo_assim: true });
  });

  it('sem valor não deixa confirmar; proposta já confirmada mostra Desfazer; expirada fica indisponível', () => {
    const a = render(<CartaoProposta cartao={cartao({ valor: null })} />);
    expect(screen.getByRole('button', { name: 'Está certo' })).toBeDisabled();
    a.unmount();
    const b = render(<CartaoProposta cartao={cartao({ status: 'confirmada', lancamentoId: 'L1' })} />);
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
    b.unmount();
    render(<CartaoProposta cartao={cartao({ status: 'expirada' })} />);
    expect(screen.getByText('Essa proposta não está mais disponível.')).toBeInTheDocument();
  });
});
