import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = resolve(__dirname, '../../../..');

describe('vercel.json', () => {
  const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8')) as { regions: string[]; crons: { path: string; schedule: string }[] };

  it('roda em São Paulo e agenda o expurgo diário', () => {
    expect(vercel.regions).toEqual(['gru1']);
    expect(vercel.crons).toEqual([{ path: '/api/tarefas/expurgo', schedule: '0 6 * * *' }]);
  });
});

describe('.env.example', () => {
  const exemplo = readFileSync(resolve(raiz, '.env.example'), 'utf8');

  it('documenta toda variável lida pelo servidor', () => {
    for (const v of ['DATABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_JWT_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'ANTHROPIC_API_KEY', 'CRON_SECRET', 'DAPE_RELOGIO_FIXO']) {
      expect(exemplo, v).toMatch(new RegExp(`^#?\\s*${v}=`, 'm'));
    }
  });

  it('não tem nenhum valor real: chaves, senhas e segredos vazios ou de exemplo', () => {
    expect(exemplo).not.toMatch(/sk-ant-/);
    expect(exemplo).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/);
    expect(exemplo).toMatch(/^ANTHROPIC_API_KEY=$/m);
    expect(exemplo).toMatch(/^SUPABASE_SERVICE_ROLE_KEY=$/m);
    expect(exemplo).toMatch(/^CRON_SECRET=$/m);
  });
});
