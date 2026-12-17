import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arquivosComUserId } from './varredura-user-id';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('o user_id nunca vem do cliente', () => {
  it('nenhuma rota de API nem schema de validação menciona user_id/userId', () => {
    expect(arquivosComUserId(join(raiz, 'src/app/api'))).toEqual([]);
    expect(arquivosComUserId(join(raiz, 'src/server/validacao'))).toEqual([]);
    expect(arquivosComUserId(join(raiz, 'src/server/ia/tools'))).toEqual([]);
  });

  it('a varredura de fato acha o problema (teste da própria varredura)', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'varredura-'));
    try {
      mkdirSync(join(tmp, 'a'), { recursive: true });
      writeFileSync(join(tmp, 'a/ruim.ts'), "export const s = z.object({ user_id: z.string() });");
      writeFileSync(join(tmp, 'a/ruim2.ts'), "export const s = z.object({ userId: z.string() });");
      writeFileSync(join(tmp, 'a/boa.ts'), "export const s = z.object({ nome: z.string() });");
      expect(arquivosComUserId(tmp).map((f) => f.split('/').pop()).sort()).toEqual(['ruim.ts', 'ruim2.ts']);
    } finally {
      rmSync(tmp, { recursive: true });
    }
  });
});
