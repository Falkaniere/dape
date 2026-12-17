import { describe, expect, it } from 'vitest';
import { novoId } from '@/server/infra/ids';

describe('novoId', () => {
  it('gera UUID v7', () => {
    expect(novoId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('é único e crescente no tempo', () => {
    const ids = Array.from({ length: 50 }, () => novoId());
    expect(new Set(ids).size).toBe(50);
    expect([...ids].sort()).toEqual(ids);
  });
});
