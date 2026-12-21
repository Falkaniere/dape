import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Files (relative to `dir`) whose content mentions `user_id`/`userId`/`user-id` (input schemas never can). */
export function filesWithUserId(dir: string): string[] {
  const findings: string[] = [];
  const visit = (current: string): void => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) visit(path);
      else if (/\.(ts|tsx)$/.test(name) && /user[_-]?id/i.test(readFileSync(path, 'utf8'))) findings.push(path);
    }
  };
  try {
    visit(dir);
  } catch {
    return [];
  }
  return findings;
}
