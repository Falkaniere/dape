// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Botao } from '@/componentes/botao';
import { CartaoValor } from '@/componentes/cartao-valor';

describe('Botao', () => {
  it('é um botão de verdade e dispara o clique', async () => {
    const aoClicar = vi.fn();
    render(<Botao onClick={aoClicar}>Salvar</Botao>);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(aoClicar).toHaveBeenCalledOnce();
  });
  it('desabilitado não dispara', async () => {
    const aoClicar = vi.fn();
    render(<Botao onClick={aoClicar} disabled>Salvar</Botao>);
    await userEvent.click(screen.getByRole('button'));
    expect(aoClicar).not.toHaveBeenCalled();
  });
  it('alvo de toque de 44px', () => {
    render(<Botao>Ok</Botao>);
    expect(screen.getByRole('button').className).toMatch(/min-h-11/);
  });
});

describe('CartaoValor', () => {
  it('mostra rótulo e valor formatado pelo core', () => {
    render(<CartaoValor rotulo="Caixa" centavos={123456 as never} />);
    expect(screen.getByText('Caixa')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.234,56')).toBeInTheDocument();
  });
  it('valor negativo usa o sinal de menos tipográfico', () => {
    render(<CartaoValor rotulo="Posição" centavos={-8490 as never} />);
    expect(screen.getByText('\u2212R$ 84,90')).toBeInTheDocument();
  });
});
