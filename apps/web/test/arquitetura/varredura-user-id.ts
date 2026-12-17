import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Arquivos (relativos a `dir`) cujo conteúdo menciona `user_id`/`userId`/`user-id` (schemas de entrada nunca podem). */
export function arquivosComUserId(dir: string): string[] {
  const achados: string[] = [];
  const visitar = (atual: string): void => {
    for (const nome of readdirSync(atual)) {
      const caminho = join(atual, nome);
      if (statSync(caminho).isDirectory()) visitar(caminho);
      else if (/\.(ts|tsx)$/.test(nome) && /user[_-]?id/i.test(readFileSync(caminho, 'utf8'))) achados.push(caminho);
    }
  };
  try {
    visitar(dir);
  } catch {
    return [];
  }
  return achados;
}
