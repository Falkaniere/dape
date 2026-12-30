import { describe, expect, it } from 'vitest';
import { MAX_ANSWER_CHARS, blockedAnswer } from '@/server/ai/answer-guard';

describe('blockedAnswer', () => {
  it.each([
    ['a code block', 'Aqui está:\n```\nx = 1\n```'],
    ['a link', 'Veja em https://exemplo.com'],
    ['a link without protocol', 'Veja em www.exemplo.com'],
    ['HTML', 'Use <div class="a">oi</div>'],
    ['a function without a code block', 'Claro:\nfunction soma(a, b) {\n  return a + b;\n}'],
    ['Python without a code block', 'def soma(a, b):\n    return a + b'],
    ['SQL', 'SELECT * FROM users'],
  ])('%s is off topic', (_name, answer) => {
    expect(blockedAnswer(answer)).toBe('off_topic');
  });

  it.each([
    'Ainda cabem R$ 238,10 na fatura. Dá R$ 34 por dia até fechar.',
    'Rotativo é o juro cobrado quando você paga só uma parte da fatura. É a dívida mais cara do cartão.',
    'Vencem neste mês:\n- Luz: R$ 120;\n- Internet: R$ 99;\n- Aluguel: R$ 1.500.',
    'Importante: seu saldo fica < 0 em março e > 0 em julho.',
    'O cartão "Nubank (João)" vence dia 10 {estimativa}.',
  ])('a finance answer is shown: %s', (answer) => {
    expect(blockedAnswer(answer)).toBeNull();
  });

  it('an answer above the maximum size is too long', () => {
    expect(blockedAnswer('a'.repeat(MAX_ANSWER_CHARS))).toBeNull();
    expect(blockedAnswer('a'.repeat(MAX_ANSWER_CHARS + 1))).toBe('too_long');
  });
});
