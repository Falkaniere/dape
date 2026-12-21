import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Reads a text from `src/server/content` (terms and policy). The name never comes from the client. */
export function parseContent(name: 'terms-ai-v1' | 'privacy' | 'terms', base = join(process.cwd(), 'src', 'content')): string {
  return readFileSync(join(base, `${name}.md`), 'utf8');
}
