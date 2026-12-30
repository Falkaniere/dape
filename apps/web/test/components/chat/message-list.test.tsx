// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { tvSimulation } from '../../fixtures/purchase-simulation';
import { MessageList } from '@/components/chat/message-list';

describe('ListaMensagens', () => {
  it('vazia convida a escrever', () => {
    render(<MessageList messages={[]} />);
    expect(screen.getByText(/Diga um gasto, mande a foto da nota/)).toBeInTheDocument();
  });

  it('draws the comparison in place of the text that says the same', () => {
    render(<MessageList messages={[{ id: 'm2', role: 'assistant', text: 'a mesma coisa em texto', cards: [] }]} drawn={{ m2: { simulations: [tvSimulation()], note: 'e o resto da pergunta' } }} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('e o resto da pergunta')).toBeInTheDocument();
    expect(screen.queryByText('a mesma coisa em texto')).toBeNull();
  });

  it('shows messages as plain text (HTML is not interpreted) and the card under the user\'s message', () => {
    const { container } = render(
      <MessageList
        messages={[
          { id: 'm1', role: 'user', text: '<img src=x onerror=alert(1)> mercado 84,90', cards: [{ id: 'p1', messageId: 'm1', status: 'pending', transactionId: null, description: 'Mercado', amount: 'R$ 84,90', installments: 1, date: null, paymentMethod: null, category: null, counterpart: null, isToday: false, preview: null, balanceNote: null, correction: null }] },
          { id: 'm2', role: 'assistant', text: 'Anotei. Está certo?', cards: [] },
        ]}
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(/onerror/)).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Proposta: Mercado' })).toBeInTheDocument();
    expect(screen.getByText('Anotei. Está certo?')).toBeInTheDocument();
  });
});
