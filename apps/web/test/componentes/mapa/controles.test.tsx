// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { centavos, competencia, dataCivil } from '@dape/core';
import { GastoPorDia } from '@/componentes/mapa/gasto-por-dia';
import { ControleModo } from '@/componentes/mapa/controle-modo';
import { EscolhaSobra } from '@/componentes/mapa/escolha-sobra';

describe('GastoPorDia', () => {
  it('mostra o valor formatado e devolve centavos ao mover', () => {
    const aoMudar = vi.fn();
    render(<GastoPorDia valor={centavos(5000)} aoMudar={aoMudar} />);
    expect(screen.getByText('Gasto por dia: R$ 50,00')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '80' } });
    expect(aoMudar).toHaveBeenCalledWith(8000);
  });
  it('desabilitado no modo data', () => {
    render(<GastoPorDia valor={centavos(0)} aoMudar={() => undefined} desabilitado />);
    expect(screen.getByRole('slider')).toBeDisabled();
  });
});

describe('ControleModo', () => {
  it('troca de modo e, no modo data, escolhe o mês alvo', async () => {
    const aoMudarModo = vi.fn();
    const aoMudarAlvo = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ControleModo modo="gasto" aoMudarModo={aoMudarModo} alvo={competencia('2027-06')} aoMudarAlvo={aoMudarAlvo} hoje={dataCivil('2027-01-05')} />);
    expect(screen.queryByLabelText('Quero sair até')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText(/Quando quero sair/));
    expect(aoMudarModo).toHaveBeenCalledWith('data');
    rerender(<ControleModo modo="data" aoMudarModo={aoMudarModo} alvo={competencia('2027-06')} aoMudarAlvo={aoMudarAlvo} hoje={dataCivil('2027-01-05')} />);
    await user.selectOptions(screen.getByLabelText('Quero sair até'), 'maio de 2027');
    expect(aoMudarAlvo).toHaveBeenCalledWith('2027-05');
  });
});

describe('EscolhaSobra', () => {
  it('apresenta a avalanche como opção, não como recomendação', async () => {
    const aoMudar = vi.fn();
    render(<EscolhaSobra valor="avalanche" aoMudar={aoMudar} />);
    expect(screen.getByText(/É uma opção, não uma recomendação/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/ordem de prioridade/));
    expect(aoMudar).toHaveBeenCalledWith('ordem_manual');
  });
});
