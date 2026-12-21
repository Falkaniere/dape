import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { goldenSchema } from '../../../../../packages/core/test/golden/format';

export function loadGolden(file: string) {
  return goldenSchema.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../../../packages/core/test/golden/synthetic', file), 'utf8')));
}
