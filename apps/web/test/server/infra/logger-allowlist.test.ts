import { describe, expect, it } from 'vitest';
import { createLogger, hashUser } from '@/server/infra/logger-allowlist';

function logger() {
  const lines: string[] = [];
  return { lines, log: createLogger((l) => lines.push(l)) };
}

describe('allowlist logger', () => {
  it('emits only the allowed fields', () => {
    const { lines, log } = logger();
    log.info({ route: '/api/transactions', status: 200, duration_ms: 12, tokens: 30, user_hash: 'abc' });
    expect(JSON.parse(lines[0] as string)).toMatchObject({ level: 'info', route: '/api/transactions', status: 200, duration_ms: 12, tokens: 30, user_hash: 'abc' });
  });

  it('drops a financial field and records only the field name', () => {
    const { lines, log } = logger();
    log.info({ route: '/api/chat', status: 200, duration_ms: 5, amount: 8490 } as never);
    expect(lines[0]).not.toContain('8490');
    const issued = JSON.parse(lines[0] as string) as Record<string, unknown>;
    expect(issued['amount']).toBeUndefined();
    expect(issued['discarded_field']).toEqual(['amount']);
  });

  it('drops SEVERAL fields and never leaks the value, not even nested', () => {
    const { lines, log } = logger();
    log.error({ route: '/x', status: 500, duration_ms: 1, description: 'mercado Pão de Açúcar', balance: { c: 123456 } } as never);
    expect(lines[0]).not.toContain('Pão');
    expect(lines[0]).not.toContain('123456');
    expect((JSON.parse(lines[0] as string) as { discarded_field: string[] }).discarded_field).toEqual(['balance', 'description']);
  });

  it('error uses the error level', () => {
    const { lines, log } = logger();
    log.error({ route: '/x', status: 500, duration_ms: 1 });
    expect(JSON.parse(lines[0] as string).level).toBe('error');
  });

  it('refuses a non-primitive value in an allowed field', () => {
    const { lines, log } = logger();
    log.info({ route: { text: 'segredo' }, status: 200, duration_ms: 1 } as never);
    expect(lines[0]).not.toContain('segredo');
  });
});

describe('hashUser', () => {
  it('is deterministic, has 16 hexadecimal characters and changes with the secret', () => {
    const a = hashUser('11111111-1111-1111-1111-111111111111', 'segredo-1');
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(hashUser('11111111-1111-1111-1111-111111111111', 'segredo-1')).toBe(a);
    expect(hashUser('11111111-1111-1111-1111-111111111111', 'segredo-2')).not.toBe(a);
  });
  it('does not contain the user_id', () => {
    expect(hashUser('11111111-1111-1111-1111-111111111111', 's')).not.toContain('1111');
  });
});
