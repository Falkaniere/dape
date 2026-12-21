// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, period, dateCivil } from '@dape/core';
import { SpendingByDay } from '@/components/map/spending-by-day';
import { ControlMode } from '@/components/map/control-mode';
import { ChoiceSurplus } from '@/components/map/choice-surplus';

describe('SpendingByDay', () => {
  it('shows the formatted value and returns cents when moved', () => {
    const toChange = vi.fn();
    render(<SpendingByDay value={cents(5000)} toChange={toChange} />);
    expect(screen.getByText('Gasto por dia: R$ 50,00')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '80' } });
    expect(toChange).toHaveBeenCalledWith(8000);
  });
  it('desabilitado no modo data', () => {
    render(<SpendingByDay value={cents(0)} toChange={() => undefined} disabled />);
    expect(screen.getByRole('slider')).toBeDisabled();
  });
});

describe('ControlMode', () => {
  it('switches mode and, in date mode, picks the target month', async () => {
    const toChangeMode = vi.fn();
    const toChangeTarget = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ControlMode mode="spending" toChangeMode={toChangeMode} target={period('2027-06')} toChangeTarget={toChangeTarget} today={dateCivil('2027-01-05')} />);
    expect(screen.queryByLabelText('Quero sair até')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText(/Quando quero sair/));
    expect(toChangeMode).toHaveBeenCalledWith('date');
    rerender(<ControlMode mode="date" toChangeMode={toChangeMode} target={period('2027-06')} toChangeTarget={toChangeTarget} today={dateCivil('2027-01-05')} />);
    await user.selectOptions(screen.getByLabelText('Quero sair até'), 'maio de 2027');
    expect(toChangeTarget).toHaveBeenCalledWith('2027-05');
  });
});

describe('ChoiceSurplus', () => {
  it('presents the avalanche as an option, not as a recommendation', async () => {
    const toChange = vi.fn();
    render(<ChoiceSurplus value="avalanche" toChange={toChange} />);
    expect(screen.getByText(/É uma opção, não uma recomendação/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/ordem de prioridade/));
    expect(toChange).toHaveBeenCalledWith('manual_order');
  });
});
