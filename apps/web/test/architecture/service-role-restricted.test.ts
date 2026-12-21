import { describe, expect, it } from 'vitest';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

async function violations(file: string, code: string): Promise<string[]> {
  const eslint = new ESLint({ cwd: root });
  const [r] = await eslint.lintText(code, { filePath: resolve(root, file) });
  return (r?.messages ?? []).filter((m) => m.ruleId === 'no-restricted-imports').map((m) => m.message);
}

const IMPORTS = "import { readServiceRoleConfig } from '@/server/privileged/client-service-role';\nexport const x = readServiceRoleConfig;\n";

describe('service_role only in the purge and in profile deletion', () => {
  it('any other module that imports the service client fails the lint', async () => {
    for (const file of ['apps/web/src/server/use-cases/qualquer.ts', 'apps/web/src/app/api/transactions/route.ts', 'apps/web/src/components/x.tsx', 'apps/web/src/server/composition.ts']) {
      expect(await violations(file, IMPORTS), file).not.toEqual([]);
    }
  });

  it('a relative import is also blocked', async () => {
    expect(await violations('apps/web/src/server/use-cases/other.ts', "import { x } from '../privileged/composition';\nexport { x };\n")).not.toEqual([]);
  });

  it('the privileged directory, the purge route and the deletion route may import it', async () => {
    for (const file of ['apps/web/src/server/privileged/composition.ts', 'apps/web/src/app/api/tasks/purge/route.ts', 'apps/web/src/app/api/profile/delete/route.ts']) {
      expect(await violations(file, IMPORTS), file).toEqual([]);
    }
  });
});
