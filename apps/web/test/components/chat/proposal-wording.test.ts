import { expect, it } from 'vitest';
import { fitsInWords, overCeilingInWords } from '@/components/chat/proposal-wording';
import { reais } from '../../fixtures/now-snapshot';

const fits = (before: number, after: number) => fitsInWords({ before: reais(before), after: reais(after) });

it('says how much fits afterwards, or how much it goes above', () => {
  expect(fits(323, 238.1)).toEqual({ text: 'Depois disso, cabem R$ 238,10', above: false });
  expect(fits(323, -100)).toEqual({ text: 'Depois disso, a fatura fica R$ 100 acima do teto', above: true });
});
it('says when nothing changes', () => {
  expect(fits(323, 323)).toEqual({ text: 'Não muda o que cabe na fatura aberta: R$ 323', above: false });
  expect(fits(-50, -50)).toEqual({ text: 'A fatura aberta não muda: continua R$ 50 acima do teto', above: true });
});
it('warns only about the category that was chosen', () => {
  const preview = { overCeiling: [{ category: 'mercado', amount: reais(164.9) }] };
  expect(overCeilingInWords('mercado', preview)).toBe('Mercado fica R$ 164,90 acima do teto.');
  expect(overCeilingInWords('lazer', preview)).toBeNull();
  expect(overCeilingInWords(null, preview)).toBeNull();
});
