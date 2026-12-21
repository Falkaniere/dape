// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { centavos, projetar } from '@dape/core';
import { carregarGolden } from './golden';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { CabecalhoSaida } from '@/componentes/mapa/cabecalho-saida';

const g1 = carregarGolden('01-emprestimo-boleto.json');

describe('CabecalhoSaida', () => {
  it('com saída: "Você sai do buraco em fevereiro de 2027"', () => {
    render(<CabecalhoSaida projecao={projetar(g1.snapshot, g1.hoje, { gastoDiario: centavos(5000), estrategiaSobra: 'avalanche' })} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Você sai do buraco em fevereiro de 2027');
    expect(screen.getByText('O que você tem menos o que você deve, no fim de cada mês.')).toBeInTheDocument();
  });
  it('dívida que cresce: mensagem certa, link para a Conversa e nenhum mês de saída', () => {
    render(<CabecalhoSaida projecao={{ tipo: 'completa', degraus: [], mesSaida: null, motivoSemSaida: 'divida_cresce' }} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Com esse ritmo a dívida cresce. Vamos ver o que muda isso.');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/conversa');
    expect(screen.queryByText(/Você sai do buraco/)).not.toBeInTheDocument();
  });
  it('além do horizonte: "Mais de 10 anos neste ritmo."', () => {
    render(<CabecalhoSaida projecao={{ tipo: 'completa', degraus: [], mesSaida: null, motivoSemSaida: 'horizonte' }} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Mais de 10 anos neste ritmo.');
  });
  it('incompleta: pergunta o que falta', () => {
    render(<CabecalhoSaida projecao={{ tipo: 'incompleta', pendencias: [{ tipo: 'conta_sem_saldo', id: 'c', descricao: 'Qual é o saldo de Conta Itaú?' }] }} />);
    expect(screen.getByText('Qual é o saldo de Conta Itaú?')).toBeInTheDocument();
  });
});
