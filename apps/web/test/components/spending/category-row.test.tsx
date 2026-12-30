// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CategoryRow } from '@/components/spending/category-row';
import { reais, spendingView } from '../../fixtures/spending-view';

const [groceries] = spendingView.categories as [(typeof spendingView.categories)[number]];
const show = (over: Partial<typeof groceries> = {}, onOpen = vi.fn()) => render(<CategoryRow category={{ ...groceries, ...over }} onOpen={onOpen} />);

describe('CategoryRow', () => {
  it('above the ceiling, says it in words besides the color', () => {
    show();
    expect(screen.getByRole('button')).toHaveAccessibleName('Mercado R$ 1.180 de R$ 1.100 R$ 80 acima do teto');
    expect(screen.getByText(/acima/).className).toMatch(/text-alert/);
  });
  it('within, says how far below the ceiling, in neutral; red is only for above', () => {
    show({ spent: reais(290), ceiling: reais(380), left: reais(90) });
    expect(screen.getByText('R$ 90 abaixo do teto').className).not.toMatch(/alert|green/);
  });
  it('nothing spent and exactly at the ceiling', () => {
    show({ spent: reais(0), ceiling: reais(150), left: reais(150) });
    expect(screen.getByText('Nada gasto. R$ 150 abaixo do teto')).toBeInTheDocument();
    show({ spent: reais(150), ceiling: reais(150), left: reais(0) });
    expect(screen.getByText('Chegou no teto')).toBeInTheDocument();
  });
  it('without a ceiling shows only the spending and offers one; what has no category asks for it', async () => {
    const onOpen = vi.fn();
    show({ ceiling: null, left: null }, onOpen);
    expect(screen.queryByText(/ de R\$/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Definir teto/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    show({ id: null, label: 'Sem categoria', ceiling: null, left: null });
    expect(screen.getByRole('button', { name: /Sem categoria.*Classificar/ })).toBeInTheDocument();
  });
});
