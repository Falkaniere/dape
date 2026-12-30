// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { DocumentReview } from '@/components/documents/document-review';
import { reviewBatch, reviewItem } from '../../fixtures/review-batch';
import { fakeSend } from '../first-run/support';

const paymentMethods = [{ id: 'cart', name: 'Itaú', type: 'card' as const }];
const withoutMethod = reviewItem({ status: 'needs_data', checkedByDefault: false, missing: [{ field: 'paymentMethod', question: 'Foi em qual conta ou cartão?' }] });

describe('DocumentReview', () => {
  it('asks for the account or card before the lines, when the reading did not have it', async () => {
    const { send } = fakeSend({ status: 200, body: { items: [reviewItem()] } });
    render(<DocumentReview batch={reviewBatch({ documentTotal: null, items: [withoutMethod] })} paymentMethods={paymentMethods} send={send} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Itaú' }));
    expect(await screen.findByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
  });

  it('a line the chosen method does not take is shown, without asking again', async () => {
    const { send } = fakeSend({ status: 200, body: { items: [withoutMethod] } });
    render(<DocumentReview batch={reviewBatch({ items: [withoutMethod] })} paymentMethods={paymentMethods} send={send} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Itaú' }));
    expect(await screen.findByText('Falta: Foi em qual conta ou cartão?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Itaú' })).toBeNull();
  });

  it('after recording, leads to Gastos, where the pending difference is', async () => {
    const { send } = fakeSend({ status: 200, body: { confirmed: 4, discarded: 1, discrepancy: 4700 } });
    render(<DocumentReview batch={reviewBatch()} paymentMethods={paymentMethods} send={send} />);
    expect(screen.queryByRole('link')).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Anotar 4 e deixar uma pendência de R$ 47' }));
    expect(await screen.findByRole('link', { name: 'Ver em Gastos' })).toHaveAttribute('href', '/spending');
  });

  it('opened again after everything was decided, says so', () => {
    render(<DocumentReview batch={reviewBatch({ items: [] })} paymentMethods={paymentMethods} />);
    expect(screen.getByText('Não há mais linhas deste documento para conferir.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar para a Conversa' })).toHaveAttribute('href', '/chat');
  });
});
