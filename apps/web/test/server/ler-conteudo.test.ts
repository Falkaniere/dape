import { describe, expect, it } from 'vitest';
import { lerConteudo } from '@/server/conteudo/ler-conteudo';
import { join } from 'node:path';

const base = join(__dirname, '../../src/conteudo');

describe('lerConteudo', () => {
  const termo = lerConteudo('termo-ia-v1', base);
  it('traz o termo da IA em linguagem simples', () => {
    expect(termo).toContain('Como a IA do dápé usa os seus dados');
  });
  it('diz que o texto passa pela API da Anthropic (EUA) e que não treina modelos sem permissão', () => {
    expect(termo).toContain('Anthropic');
    expect(termo).toContain('Estados Unidos');
    expect(termo).toContain('não é usado para treinar modelos');
  });
  it('lista os prazos de retenção (90 dias, 24 horas, 7 dias)', () => {
    expect(termo).toMatch(/90 dias/);
    expect(termo).toMatch(/24 horas/);
    expect(termo).toMatch(/7 dias/);
  });
  it('avisa para não enviar senha de banco, número de cartão ou CPF', () => {
    expect(termo).toContain('senha de banco, número de cartão ou CPF');
  });
  it('marca a pendência de confirmar a retenção da Anthropic', () => {
    expect(termo).toContain('revisão humana pendente');
  });
});
