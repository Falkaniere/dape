// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, referenceMonth, civilDate } from '@dape/core';
import { SpendingByDay } from '@/components/map/spending-by-day';
import { ModeControl } from '@/components/map/mode-control';
import { SurplusChoice } from '@/components/map/surplus-choice';

describe('GastoPorDia', () => {
  it('shows the formatted value and returns cents when moved', () => {
    const onChange = vi.fn();
    render(<SpendingByDay amount={cents(5000)} onChange={onChange} />);
    expect(screen.getByText('Gasto por dia: R$ 50,00')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '80' } });
    expect(onChange).toHaveBeenCalledWith(8000);
  });
  it('disabled in date mode', () => {
    render(<SpendingByDay amount={cents(0)} onChange={() => undefined} disabled />);
    expect(screen.getByRole('slider')).toBeDisabled();
  });
});

describe('ControleModo', () => {
  it('switches mode and, in date mode, picks the target month', async () => {
    const onChangeMode = vi.fn();
    const onChangeTarget = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ModeControl mode="spending" onChangeMode={onChangeMode} target={referenceMonth('2027-06')} onChangeTarget={onChangeTarget} today={civilDate('2027-01-05')} />);
    expect(screen.queryByLabelText('Quero sair até')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText(/Quando quero sair/));
    expect(onChangeMode).toHaveBeenCalledWith('date');
    rerender(<ModeControl mode="date" onChangeMode={onChangeMode} target={referenceMonth('2027-06')} onChangeTarget={onChangeTarget} today={civilDate('2027-01-05')} />);
    await user.selectOptions(screen.getByLabelText('Quero sair até'), 'maio de 2027');
    expect(onChangeTarget).toHaveBeenCalledWith('2027-05');
  });
});

describe('EscolhaSobra', () => {
  it('presents the avalanche as an option, not as a recommendation', async () => {
    const onChange = vi.fn();
    render(<SurplusChoice amount="avalanche" onChange={onChange} />);
    expect(screen.getByText(/É uma opção, não uma recomendação/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/ordem de prioridade/));
    expect(onChange).toHaveBeenCalledWith('manual_order');
  });
});
