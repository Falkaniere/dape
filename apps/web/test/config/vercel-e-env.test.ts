import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../../..');

describe('vercel.json', () => {
  const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8')) as { regions: string[]; crons: { path: string; schedule: string }[] };

  it('runs in São Paulo and schedules the daily purge', () => {
    expect(vercel.regions).toEqual(['gru1']);
    expect(vercel.crons).toEqual([{ path: '/api/tasks/purge', schedule: '0 6 * * *' }]);
  });
});

describe('.env.example', () => {
  const example = readFileSync(resolve(root, '.env.example'), 'utf8');

  it('documents every variable read by the server', () => {
    for (const v of ['DATABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_JWT_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'ANTHROPIC_API_KEY', 'CRON_SECRET', 'DAPE_RELOGIO_FIXO']) {
      expect(example, v).toMatch(new RegExp(`^#?\\s*${v}=`, 'm'));
    }
  });

  it('has no real value: keys, passwords and secrets are empty or examples', () => {
    expect(example).not.toMatch(/sk-ant-/);
    expect(example).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/);
    expect(example).toMatch(/^ANTHROPIC_API_KEY=$/m);
    expect(example).toMatch(/^SUPABASE_SERVICE_ROLE_KEY=$/m);
    expect(example).toMatch(/^CRON_SECRET=$/m);
  });
});
