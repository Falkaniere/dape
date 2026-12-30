// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tour } from '@/components/tour/tour';
import { tourSteps } from '@/components/tour/steps';

HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };

// jsdom has no layout: here, what is not `hidden` is showing.
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function rects(this: Element) { return (this.hasAttribute('hidden') ? [] : [{}]) as unknown as DOMRectList; });
});
afterEach(() => vi.restoreAllMocks());

function show(targets: string[], onEnd = vi.fn()) {
  render(<>{targets.map((t) => <span key={t} data-tour={t} />)}<span data-tour="record" hidden /><Tour steps={tourSteps('statement')} onEnd={onEnd} /></>);
  return onEnd;
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('Tour', () => {
  it('goes through the stops, forward and back, and ends at the last one', async () => {
    const onEnd = show(['number', 'spending', 'chat']);
    expect(screen.getByRole('dialog', { name: 'Esta é a sua tela principal' })).toHaveTextContent('1 de 3');
    expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull();
    await press('Próximo');
    expect(screen.getByRole('dialog', { name: 'Gastos: para onde foi' })).toHaveTextContent('2 de 3');
    await waitFor(() => expect(screen.getByRole('heading')).toHaveFocus());
    await press('Voltar');
    expect(screen.getByRole('dialog', { name: 'Esta é a sua tela principal' })).toBeInTheDocument();
    await press('Próximo');
    await press('Próximo');
    expect(screen.queryByRole('button', { name: 'Pular tour' })).toBeNull();
    expect(onEnd).not.toHaveBeenCalled();
    await press('Começar a usar');
    expect(onEnd).toHaveBeenCalledOnce();
  });
  it('leaves out what is hidden or not on the screen', () => {
    show(['number', 'accounts']);
    expect(screen.getByRole('dialog')).toHaveTextContent('1 de 2');
  });
  it('can be skipped from the first stop', async () => {
    const onEnd = show(['number', 'spending']);
    await press('Pular tour');
    expect(onEnd).toHaveBeenCalledOnce();
  });
  it('shows nothing when there is nothing to point at', () => {
    show([]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
