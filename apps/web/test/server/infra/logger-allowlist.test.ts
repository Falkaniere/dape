import { describe, expect, it } from 'vitest';
import { criarLogger, hashDoUsuario } from '@/server/infra/logger-allowlist';

function logger() {
  const linhas: string[] = [];
  return { linhas, log: criarLogger((l) => linhas.push(l)) };
}

describe('logger com allowlist', () => {
  it('emite só os campos permitidos', () => {
    const { linhas, log } = logger();
    log.info({ rota: '/api/mapa', status: 200, duracao_ms: 12, tokens: 30, user_hash: 'abc' });
    expect(JSON.parse(linhas[0] as string)).toMatchObject({ nivel: 'info', rota: '/api/mapa', status: 200, duracao_ms: 12, tokens: 30, user_hash: 'abc' });
  });

  it('descarta campo financeiro e registra só o nome do campo', () => {
    const { linhas, log } = logger();
    log.info({ rota: '/api/chat', status: 200, duracao_ms: 5, valor: 8490 } as never);
    expect(linhas[0]).not.toContain('8490');
    const emitido = JSON.parse(linhas[0] as string) as Record<string, unknown>;
    expect(emitido['valor']).toBeUndefined();
    expect(emitido['campo_descartado']).toEqual(['valor']);
  });

  it('descarta VÁRIOS campos e nunca vaza o valor, nem aninhado', () => {
    const { linhas, log } = logger();
    log.erro({ rota: '/x', status: 500, duracao_ms: 1, descricao: 'mercado Pão de Açúcar', saldo: { c: 123456 } } as never);
    expect(linhas[0]).not.toContain('Pão');
    expect(linhas[0]).not.toContain('123456');
    expect((JSON.parse(linhas[0] as string) as { campo_descartado: string[] }).campo_descartado).toEqual(['descricao', 'saldo']);
  });

  it('erro usa o nível erro', () => {
    const { linhas, log } = logger();
    log.erro({ rota: '/x', status: 500, duracao_ms: 1 });
    expect(JSON.parse(linhas[0] as string).nivel).toBe('erro');
  });

  it('recusa valor não primitivo em campo permitido', () => {
    const { linhas, log } = logger();
    log.info({ rota: { texto: 'segredo' }, status: 200, duracao_ms: 1 } as never);
    expect(linhas[0]).not.toContain('segredo');
  });
});

describe('hashDoUsuario', () => {
  it('é determinístico, tem 16 caracteres hexadecimais e muda com o segredo', () => {
    const a = hashDoUsuario('11111111-1111-1111-1111-111111111111', 'segredo-1');
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(hashDoUsuario('11111111-1111-1111-1111-111111111111', 'segredo-1')).toBe(a);
    expect(hashDoUsuario('11111111-1111-1111-1111-111111111111', 'segredo-2')).not.toBe(a);
  });
  it('não contém o user_id', () => {
    expect(hashDoUsuario('11111111-1111-1111-1111-111111111111', 's')).not.toContain('1111');
  });
});
