import { describe, expect, it } from 'vitest';
import { planView } from '@/server/use-cases/billing/plan-view';
import { entitlement } from '../../../support/entitlement';

const now = new Date('2027-03-10T12:00:00Z');
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
const view = (over: Parameters<typeof entitlement>[0], subscribed = false) => planView(entitlement(over), subscribed, now);

describe('planView', () => {
  it('early in the trial there is nothing to say', () => {
    expect(view({ access: 'trial', trialEndsAt: days(5) })).toMatchObject({ blocked: null, notice: null, firstCharge: '15/03' });
  });

  it('warns in the last two days, in the São Paulo date', () => {
    const v = view({ access: 'trial', trialEndsAt: new Date('2027-03-12T02:00:00Z') });
    expect(v.notice).toEqual({ text: 'Seu teste grátis termina em 11/03. Escolha um plano para continuar conversando.', href: '/plans', action: 'Ver planos' });
    expect(v.firstCharge).toBeNull();
  });

  it('who already subscribed is not asked again', () => {
    expect(view({ access: 'trial', trialEndsAt: days(1) }, true)).toMatchObject({ notice: null, subscribed: true });
  });

  it('a late payment shows the date access stops', () => {
    const v = view({ access: 'grace', status: 'past_due', pastDueSince: days(-1) }, true);
    expect(v.notice?.text).toBe('Não conseguimos cobrar sua assinatura. Atualize o pagamento até 16/03 para não perder o chat.');
    expect(v.notice?.href).toBe('/settings');
  });

  it.each([
    [{ status: 'trialing' as const }, 'Seu teste grátis acabou.'],
    [{ status: 'past_due' as const, pastDueSince: days(-9) }, 'pausada por falta de pagamento'],
    [{ status: 'canceled' as const }, 'Sua assinatura acabou.'],
  ])('read only %o', (over, text) => {
    expect(view({ access: 'read_only', ...over }).blocked).toContain(text);
  });

  it.each([
    [{ access: 'trial' as const, trialEndsAt: days(3) }, 'Teste grátis até 13/03.'],
    [{ access: 'paid' as const, status: 'active' as const, currentPeriodEnd: days(10) }, 'Próxima cobrança em 20/03.'],
    [{ access: 'paid' as const, status: 'active' as const, currentPeriodEnd: days(10), cancelAtPeriodEnd: true }, 'Cancelada. O acesso vale até 20/03.'],
    [{ access: 'read_only' as const }, 'Sem assinatura ativa.'],
  ])('situation %o', (over, text) => {
    expect(view(over).situation).toBe(text);
  });

  it('only a plan with several-files import has slots for it', () => {
    expect(view({ access: 'paid', multiMonth: true, documentsLimit: 60, documentsUsed: 58 }).multiMonthSlots).toBe(2);
    expect(view({ access: 'paid', multiMonth: false }).multiMonthSlots).toBeNull();
  });
});
