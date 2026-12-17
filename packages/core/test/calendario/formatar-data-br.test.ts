import { describe, expect, it } from 'vitest';
import { dataCivil } from '../../src/tipos/marcas';
import { formatarDataBR } from '../../src/calendario/formatar-data-br';
import { numerosCanonicos } from '../../src/ia/numeros-canonicos';

describe('formatarDataBR', () => {
  it('dd/mm/aaaa', () => expect(formatarDataBR(dataCivil('2027-02-10'))).toBe('10/02/2027'));
  it('é lida de volta pelo verificador de números', () => {
    const hoje = dataCivil('2027-01-05');
    expect(numerosCanonicos(formatarDataBR(dataCivil('2027-02-10')), hoje)).toEqual([{ tipo: 'data', data: '2027-02-10' }]);
  });
});
