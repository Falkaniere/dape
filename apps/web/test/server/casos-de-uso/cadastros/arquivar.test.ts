import { describe, expect, it } from 'vitest';
import { arquivar } from '@/server/casos-de-uso/cadastros/arquivar';
import { NaoEncontrado } from '@/server/casos-de-uso/cadastros/dependencias';
import { TX, depFalsa } from './falsos';

describe('arquivar', () => {
  it('arquiva um id existente', async () => {
    const { dep, arquivados } = depFalsa(['c1']);
    expect(await arquivar(dep, TX, { idempotencyKey: 'k', tipo: 'arquivar', alvo: 'conta', id: 'c1' })).toBe('c1');
    expect(arquivados).toEqual(['c1']);
  });
  it('id inexistente (ou de outro usuário) → NaoEncontrado', async () => {
    const { dep } = depFalsa([]);
    await expect(arquivar(dep, TX, { idempotencyKey: 'k', tipo: 'arquivar', alvo: 'conta', id: 'x' })).rejects.toBeInstanceOf(NaoEncontrado);
  });
});
