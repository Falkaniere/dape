import { describe, expect, it } from 'vitest';
import { accessRefusal, documentLimitText } from '@/server/use-cases/billing/messages';
import { entitlement } from '../../../support/entitlement';

describe('billing messages', () => {
  it('tells an ended trial apart from a subscription that stopped', () => {
    expect(accessRefusal(entitlement({ access: 'read_only' }))).toBe('trial_ended');
    expect(accessRefusal(entitlement({ access: 'read_only', status: 'past_due' }))).toBe('subscription_inactive');
    expect(accessRefusal(entitlement({ access: 'read_only', status: 'canceled' }))).toBe('subscription_inactive');
  });

  it('the document limit comes from the plan and says what to do next', () => {
    expect(documentLimitText(entitlement())).toMatch(/20 documentos do teste grátis.*escolha um plano/);
    expect(documentLimitText(entitlement({ access: 'paid' }))).toMatch(/20 documentos deste mês.*dia 1º.*Escada/);
    expect(documentLimitText(entitlement({ access: 'paid', plan: 'plus', documentsLimit: 60 }))).toMatch(/60 documentos deste mês.*formulário/);
  });
});
