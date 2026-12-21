import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { filesWithUserId } from './scan-user-id';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('user_id never comes from the client', () => {
  it('no API route or validation schema mentions user_id/userId', () => {
    expect(filesWithUserId(join(root, 'src/app/api'))).toEqual([]);
    expect(filesWithUserId(join(root, 'src/server/validation'))).toEqual([]);
    expect(filesWithUserId(join(root, 'src/server/ai/tools'))).toEqual([]);
  });

  it('the scan really finds the problem (test of the scan itself)', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'scan'));
    try {
      mkdirSync(join(tmp, 'a'), { recursive: true });
      writeFileSync(join(tmp, 'a/bad.ts'), "export const s = z.object({ user_id: z.string() });");
      writeFileSync(join(tmp, 'a/bad2.ts'), "export const s = z.object({ userId: z.string() });");
      writeFileSync(join(tmp, 'a/boa.ts'), "export const s = z.object({ nome: z.string() });");
      expect(filesWithUserId(tmp).map((f) => f.split('/').pop()).sort()).toEqual(['bad.ts', 'bad2.ts']);
    } finally {
      rmSync(tmp, { recursive: true });
    }
  });
});
