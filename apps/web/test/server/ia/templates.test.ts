import { describe, expect, it } from 'vitest';
import { TEMPLATES, templateParaNumeroSemFonte } from '@/server/ia/templates';

describe('templates', () => {
  it('nenhum template contém dígito: número nunca vem de texto fixo', () => {
    for (const texto of Object.values(TEMPLATES)) expect(texto).not.toMatch(/\d/);
  });

  it('na falha do verificador, oferece o cálculo pelo app e não repete o número da IA', () => {
    const texto = templateParaNumeroSemFonte();
    expect(texto).toMatch(/Mapa|calcul/i);
    expect(texto).not.toMatch(/\d/);
  });

  it('a indisponibilidade da IA leva ao formulário manual', () => {
    expect(TEMPLATES.ia_indisponivel).toMatch(/formulário/);
  });
});
