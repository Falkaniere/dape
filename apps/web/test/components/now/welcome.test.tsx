// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Welcome } from '@/components/now/welcome';

describe('Welcome', () => {
  it.each([
    ['statement', 'Pronto. Esta é a sua tela principal: quanto ainda cabe na fatura.'],
    ['month_end', 'Pronto. Esta é a sua tela principal: como o mês termina.'],
    ['missing', 'Esta é a sua tela principal. Ela responde quando você informar o que falta.'],
    ['incomplete', 'Esta é a sua tela principal. Ela responde quando você informar o que falta.'],
  ] as const)('with %s, promises only what the screen shows', (answer, text) => {
    render(<Welcome answer={answer} onDismiss={() => undefined} />);
    expect(screen.getByRole('status')).toHaveTextContent(text);
  });
  it('is dismissed by its button', async () => {
    const onDismiss = vi.fn();
    render(<Welcome answer="statement" onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
