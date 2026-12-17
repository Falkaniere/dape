import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { esquemaGolden } from '../../../../../packages/core/test/golden/formato';

export function carregarGolden(arquivo: string) {
  return esquemaGolden.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../../../packages/core/test/golden/sinteticos', arquivo), 'utf8')));
}
