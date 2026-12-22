// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { SubscriptionSection } from '@/components/settings/subscription-section';
import { PlanChoice } from '@/components/billing/plan-choice';
import { PlanNotice } from '@/components/billing/plan-notice';
import { PaymentConfirmation } from '@/components/billing/payment-confirmation';
import type { PlanView } from '@/server/use-cases/billing/plan-view';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const view = (over: Partial<PlanView> = {}): PlanView => ({ blocked: null, notice: null, subscribed: false, plan: 'basic', firstCharge: '15/03', situation: 'Próxima cobrança em 20/03.', documentsUsed: 3, documentsLimit: 60, multiMonthSlots: null, ...over });

afterEach(() => vi.useRealTimers());

describe('PlanChoice', () => {
  it('shows both plans, prices, limits and the first charge day', () => {
    render(<PlanChoice view={view()} />);
    expect(screen.getByText('R$ 9,99 por mês')).toBeVisible();
    expect(screen.getByText('R$ 19,90 por mês')).toBeVisible();
    expect(screen.getByText(/60 documentos por mês/)).toBeVisible();
    expect(screen.getByText(/primeira cobrança só acontece em 15\/03/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Assinar o Degrau' })).toBeEnabled();
  });

  it('without trial left, says the charge is now', () => {
    render(<PlanChoice view={view({ firstCharge: null })} />);
    expect(screen.getByText(/cobrança é feita agora/)).toBeVisible();
  });

  it('a subscriber manages instead of subscribing again', () => {
    render(<PlanChoice view={view({ subscribed: true, plan: 'plus' })} />);
    expect(screen.getByText('Você assina o Escada.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Gerenciar assinatura' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Assinar o Degrau' })).toBeNull();
  });
});

describe('PlanNotice', () => {
  it('links to where the person solves it, and renders nothing without a notice', () => {
    const { container, rerender } = render(<PlanNotice notice={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<PlanNotice notice={{ text: 'Termina amanhã.', href: '/plans', action: 'Ver planos' }} />);
    expect(screen.getByRole('link', { name: 'Ver planos' })).toHaveAttribute('href', '/plans');
  });
});

describe('PaymentConfirmation', () => {
  it('rereads the page until the webhook arrives, then gives up quietly', () => {
    vi.useFakeTimers();
    render(<PaymentConfirmation />);
    expect(screen.getByRole('status')).toHaveTextContent('Confirmando seu pagamento');
    for (let i = 0; i < 15; i += 1) act(() => void vi.advanceTimersByTime(3000));
    expect(refresh).toHaveBeenCalledTimes(10);
    expect(screen.getByRole('status')).toHaveTextContent('pode levar alguns minutos');
  });
});

describe('SubscriptionSection', () => {
  it('shows plan, next charge, documents used and the portal button', () => {
    render(<SubscriptionSection view={view({ subscribed: true, plan: 'plus' })} />);
    expect(screen.getByText('Plano Escada')).toBeVisible();
    expect(screen.getByText('Próxima cobrança em 20/03.')).toBeVisible();
    expect(screen.getByText('3 de 60 documentos usados.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Gerenciar assinatura' })).toBeVisible();
  });

  it('without a subscription, offers the plans', () => {
    render(<SubscriptionSection view={view()} />);
    expect(screen.getByRole('link', { name: 'Ver planos' })).toHaveAttribute('href', '/plans');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
