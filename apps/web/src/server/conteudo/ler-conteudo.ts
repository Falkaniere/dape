import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Lê um texto de `src/conteudo` (termos e política). O nome nunca vem do cliente. */
export function lerConteudo(nome: 'termo-ia-v1' | 'privacidade' | 'termos', base = join(process.cwd(), 'src', 'conteudo')): string {
  return readFileSync(join(base, `${nome}.md`), 'utf8');
}
