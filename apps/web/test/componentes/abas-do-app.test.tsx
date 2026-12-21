import { describe, expect, it } from 'vitest';
import { ABAS_DO_APP, abaAtiva } from '@/componentes/abas-do-app';

describe('abas do app', () => {
  it('são Mapa, Conversa, Contas e Reserva, nesta ordem', () => {
    expect(ABAS_DO_APP.map((a) => a.href)).toEqual(['/mapa', '/conversa', '/contas', '/reserva']);
  });
  it('a aba vale para a rota e as subrotas, não para prefixos parecidos', () => {
    expect(abaAtiva('/contas', '/contas')).toBe(true);
    expect(abaAtiva('/contas/nova', '/contas')).toBe(true);
    expect(abaAtiva('/contasx', '/contas')).toBe(false);
    expect(abaAtiva('/mapa', '/contas')).toBe(false);
  });
});
