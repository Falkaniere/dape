import { describe, expect, it } from 'vitest';
import { mesCheio, mesCurto } from '@/componentes/meses';

describe('nomes de mês para a tela', () => {
  it('mesCurto dá as 3 letras em português', () => {
    expect(mesCurto('2027-01' as never)).toBe('Jan');
    expect(mesCurto('2027-09' as never)).toBe('Set');
    expect(mesCurto('2027-12' as never)).toBe('Dez');
  });
  it('mesCheio dá o nome com inicial maiúscula, sem o ano', () => {
    expect(mesCheio('2027-03' as never)).toBe('Março');
    expect(mesCheio('2028-05' as never)).toBe('Maio');
  });
});
