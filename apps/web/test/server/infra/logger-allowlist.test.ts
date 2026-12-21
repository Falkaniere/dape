import { describe, expect, it } from 'vitest';
import { createLogger, userHash } from '@/server/infra/logger-allowlist';

function logger() {
  const lines: string[] = [];
  return { lines, log: createLogger((l) => lines.push(l)) };
}

describe('logger with an allowlist', () => {
  it('emits only the allowed fields', () => {
    const { lines, log } = logger();
    log.info({ route: '/api/map', status: 200, duration_ms: 12, tokens: 30, user_hash: 'abc' });
    expect(JSON.parse(lines[0] as string)).toMatchObject({ level: 'info', route: '/api/map', status: 200, duration_ms: 12, tokens: 30, user_hash: 'abc' });
  });

  it('discards a financial field and records only the field name', () => {
    const { lines, log } = logger();
    log.info({ route: '/api/chat', status: 200, duration_ms: 5, value: 8490 } as never);
    expect(lines[0]).not.toContain('8490');
    const emitted = JSON.parse(lines[0] as string) as Record<string, unknown>;
    expect(emitted['value']).toBeUndefined();
    expect(emitted['field_discarded']).toEqual(['value']);
  });

  it('discards SEVERAL fields and never leaks the value, not even nested', () => {
    const { lines, log } = logger();
    log.error({ route: '/x', status: 500, duration_ms: 1, description: 'mercado Pão de Açúcar', balance: { c: 123456 } } as never);
    expect(lines[0]).not.toContain('Pão');
    expect(lines[0]).not.toContain('123456');
    expect((JSON.parse(lines[0] as string) as { field_discarded: string[] }).field_discarded).toEqual(['balance', 'description']);
  });

  it('an error uses the error level', () => {
    const { lines, log } = logger();
    log.error({ route: '/x', status: 500, duration_ms: 1 });
    expect(JSON.parse(lines[0] as string).level).toBe('error');
  });

  it('refuses a non-primitive value in an allowed field', () => {
    const { lines, log } = logger();
    log.info({ route: { text: 'secret' }, status: 200, duration_ms: 1 } as never);
    expect(lines[0]).not.toContain('secret');
  });
});

describe('userHash', () => {
  it('is deterministic, has 16 hexadecimal characters and changes with the secret', () => {
    const a = userHash('11111111-1111-1111-1111-111111111111', 'secret-1');
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(userHash('11111111-1111-1111-1111-111111111111', 'secret-1')).toBe(a);
    expect(userHash('11111111-1111-1111-1111-111111111111', 'secret-2')).not.toBe(a);
  });
  it('does not contain the user_id', () => {
    expect(userHash('11111111-1111-1111-1111-111111111111', 's')).not.toContain('1111');
  });
});
