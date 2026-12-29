import { describe, expect, it } from 'vitest';
import { cents, civilDate, referenceMonth } from '@dape/core';
import { estimateInWords, headline, monthEndInWords, updatedInWords } from '@/components/money-screen/wording';

const end = (after: string[] | null, balance = 81500) => ({ referenceMonth: referenceMonth('2027-01'), balance: cents(balance), after, estimate: cents(0) });

describe('money wording', () => {
  it('the headline says how much and in how many accounts', () => {
    expect(headline(cents(124500), 1)).toBe('R$ 1.245 na conta hoje');
    expect(headline(cents(-124550), 2)).toBe('−R$ 1.245,50 nas contas hoje');
    expect(headline(null, 1)).toBe('Falta informar o seu saldo');
    expect(headline(null, 0)).toBe('Adicione a conta que você usa no dia a dia');
  });
  it('names what is left to pay, up to three', () => {
    expect(monthEndInWords(end(['Luz', 'Internet']))).toBe('Depois de pagar Luz e Internet, janeiro termina com R$ 815.');
    expect(monthEndInWords(end(['Luz']))).toBe('Depois de pagar Luz, janeiro termina com R$ 815.');
    expect(monthEndInWords(end(['A', 'B', 'C', 'D']))).toBe('Depois dos 4 pagamentos que faltam, janeiro termina com R$ 815.');
    expect(monthEndInWords(end([]))).toBe('Janeiro termina com R$ 815.');
  });
  it('without a full explanation, says what the sum has; a negative end is said as such', () => {
    expect(monthEndInWords(end(null, -100000))).toBe('Com o que ainda entra e sai, janeiro termina em −R$ 1.000.');
  });
  it('declares the estimate inside the month end', () => {
    expect(estimateInWords(cents(18000))).toBe('Estimativa: já desconta R$ 180 que você ainda deve gastar, pelo ritmo dos últimos meses.');
  });
  it('when the balance was reported', () => {
    const today = civilDate('2027-01-13');
    expect(updatedInWords(today, today)).toBe('Atualizado hoje por você');
    expect(updatedInWords(civilDate('2027-01-05'), today)).toBe('Atualizado por você em 5 de janeiro');
    expect(updatedInWords(civilDate('2026-12-05'), today)).toBe('Atualizado por você em 5 de dezembro de 2026');
    expect(updatedInWords(null, today)).toBe('Sem saldo informado');
  });
});
