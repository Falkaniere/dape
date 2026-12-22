import { describe, expect, it, vi } from 'vitest';
import { celulaCsv, exportTransactionsCsv, exportJson, lineCsv } from '@/server/use-cases/profile/export-data';
import type { ExportDependencies } from '@/server/use-cases/profile/export-data';
import { deleteProfile } from '@/server/use-cases/profile/delete-profile';
import type { DeletionDependencies } from '@/server/use-cases/profile/delete-profile';
import { handleDeletion, handleExport } from '@/server/use-cases/profile/account-handler';
import type { Tx } from '@/server/ports/db-transaction-executor';

const CLAIMS = { sub: 'a1111111-1111-4111-8111-111111111111', email: 'a@b.com', role: 'authenticated' as const };
const cred = { authorization: 'Bearer jwt', cookies: {} };
const join = async (g: AsyncGenerator<string>) => {
  let t = '';
  for await (const p of g) t += p;
  return t;
};

function exportValue(): ExportDependencies & { verifier: { verify: () => Promise<typeof CLAIMS> } } {
  return {
    executor: { withUserDbTransaction: async (_c, fn) => fn({} as Tx) },
    exportValue: {
      userTables: async () => ['accounts', 'transactions'],
      lines: async (_tx, t) => (t === 'accounts' ? [{ id: 'c1', name: 'Itaú' }] : [{ id: 'l1', description: 'Mercado', amount_cents: 8490 }]),
      transactionsForCsv: async () => [
        { id: 'l1', type: 'expense', date: '2027-03-01', description: 'Mercado, "grande"', category: null, amount_cents: 8490, total_amount_cents: 8490, installments: 1, source: 'manual', undone_at: null },
        { id: 'l2', type: 'expense', date: '2027-03-02', description: '=HYPERLINK("http://x")', category: 'outros', amount_cents: 100, total_amount_cents: 100, installments: 1, source: 'chat', undone_at: null },
      ],
    },
    clock: { now: () => new Date('2027-03-01T12:00:00Z') },
    verifier: { verify: async () => CLAIMS },
  };
}

describe('exportJson', () => {
  it('generates valid JSON, table by table, with the export date', async () => {
    const text = await join(exportJson(exportValue(), CLAIMS));
    expect(JSON.parse(text)).toEqual({
      exported_at: '2027-03-01T12:00:00.000Z',
      tables: { accounts: [{ id: 'c1', name: 'Itaú' }], transactions: [{ id: 'l1', description: 'Mercado', amount_cents: 8490 }] },
    });
  });

  it('is generated in chunks (more than one chunk), not at once', async () => {
    const chunks: string[] = [];
    for await (const p of exportJson(exportValue(), CLAIMS)) chunks.push(p);
    expect(chunks.length).toBeGreaterThan(2);
  });
});

describe('transactions CSV', () => {
  it('header + one row per transaction, with quotes escaped and formulas neutralized', async () => {
    const lines = (await join(exportTransactionsCsv(exportValue(), CLAIMS))).trimEnd().split('\n');
    expect(lines[0]).toBe('id,type,date,description,category,amount_cents,total_amount_cents,installments,source,undone_at');
    expect(lines[1]).toBe('l1,expense,2027-03-01,"Mercado, ""grande""",,8490,8490,1,manual,');
    expect(lines[2]).toContain("\"'=HYPERLINK(\"\"http://x\"\")\"");
  });

  it('csvCell: numbers stay as they are; text starting with =,+,-,@ gets an apostrophe', () => {
    expect(celulaCsv(-5)).toBe('-5');
    expect(celulaCsv('-5 reais')).toBe("'-5 reais");
    expect(celulaCsv('@alguem')).toBe("'@alguem");
    expect(celulaCsv(null)).toBe('');
    expect(lineCsv({ id: 'a', type: 't', date: 'd', description: 'x;y', category: null, amount_cents: 1, total_amount_cents: 1, installments: 1, source: 'o', undone_at: null })).toContain('"x;y"');
  });
});

describe('handleExport', () => {
  it('without a session → 401; invalid format → 422; json/csv → file with the right name', async () => {
    const dep = exportValue();
    dep.verifier.verify = async () => { throw new Error('x'); };
    expect(await handleExport(dep, { format: 'json', credentials: cred })).toMatchObject({ type: 'error', response: { status: 401 } });
    const ok = exportValue();
    expect(await handleExport(ok, { format: 'xml', credentials: cred })).toMatchObject({ type: 'error', response: { status: 422 } });
    expect(await handleExport(ok, { format: 'csv', credentials: cred })).toMatchObject({ type: 'file', name: 'dape-lancamentos.csv' });
    expect(await handleExport(ok, { format: null, credentials: cred })).toMatchObject({ type: 'file', name: 'dape-meus-data.json' });
  });
});

function deletion(codeOk = true) {
  const calls: string[] = [];
  const logs: unknown[] = [];
  const dep: DeletionDependencies = {
    codes: { verify: async (email, code) => (calls.push(`code:${email}:${code}`), codeOk) },
    storage: { deleteValue: async () => undefined, deletePrefix: async (p) => void calls.push(`prefix:${p}`) },
    profiles: { deleteValue: async (id) => void calls.push(`user:${id}`) },
    subscriptions: { cancelFor: async (id) => void calls.push(`cancel:${id}`) },
    logger: { info: (e) => void logs.push(e), error: (e) => void logs.push(e) },
  };
  return { dep, calls, logs };
}

describe('deleteProfile', () => {
  it('requires the word "excluir" before anything else', async () => {
    const e = deletion();
    expect(await deleteProfile(e.dep, CLAIMS, { confirmation: 'apagar', code: '123456' })).toEqual({ type: 'refused', reason: 'confirmation' });
    expect(e.calls).toEqual([]);
  });

  it('wrong code → refused and NOTHING is deleted', async () => {
    const e = deletion(false);
    expect(await deleteProfile(e.dep, CLAIMS, { confirmation: 'excluir', code: '000000' })).toEqual({ type: 'refused', reason: 'code' });
    expect(e.calls).toEqual(['code:a@b.com:000000']);
  });

  it('without an e-mail in the session it cannot reconfirm', async () => {
    const e = deletion();
    expect(await deleteProfile(e.dep, { sub: CLAIMS.sub, role: 'authenticated' }, { confirmation: 'excluir', code: '123456' })).toEqual({ type: 'refused', reason: 'no_email' });
  });

  it('all good: deletes the Storage prefix, then the user, and records only an anonymous counter', async () => {
    const e = deletion();
    expect(await deleteProfile(e.dep, CLAIMS, { confirmation: ' Excluir ', code: '123456' })).toEqual({ type: 'deleted' });
    expect(e.calls).toEqual(['code:a@b.com:123456', `cancel:${CLAIMS.sub}`, `prefix:${CLAIMS.sub}`, `user:${CLAIMS.sub}`]);
    expect(e.logs).toEqual([{ route: 'conta/excluida', status: 200, duration_ms: 0 }]);
    expect(JSON.stringify(e.logs)).not.toContain(CLAIMS.sub);
    expect(JSON.stringify(e.logs)).not.toContain('a@b.com');
  });
});

describe('deleteProfile with a subscription that cannot be cancelled', () => {
  it('deletes nothing', async () => {
    const e = deletion();
    e.dep.subscriptions = { cancelFor: async () => { throw new Error('stripe_500'); } };
    expect(await deleteProfile(e.dep, CLAIMS, { confirmation: 'excluir', code: '123456' })).toEqual({ type: 'refused', reason: 'subscription' });
    expect(e.calls).toEqual(['code:a@b.com:123456']);
  });
});

describe('handleDeletion', () => {
  const build = (authenticated = true, codeOk = true) => {
    const e = deletion(codeOk);
    return { e, dep: { deletion: e.dep, verifier: { verify: async () => { if (!authenticated) throw new Error('x'); return CLAIMS; } } } };
  };
  it('401 without a session; 422 with an invalid body or extra field; 403 with a wrong code; 200 on delete', async () => {
    expect((await handleDeletion(build(false).dep, { body: {}, credentials: cred })).status).toBe(401);
    expect((await handleDeletion(build().dep, { body: { confirmation: 'excluir' }, credentials: cred })).status).toBe(422);
    expect((await handleDeletion(build().dep, { body: { confirmation: 'excluir', code: '1', user_id: 'x' }, credentials: cred })).status).toBe(422);
    expect((await handleDeletion(build().dep, { body: { confirmation: 'x', code: '123456' }, credentials: cred })).status).toBe(422);
    expect((await handleDeletion(build(true, false).dep, { body: { confirmation: 'excluir', code: '123456' }, credentials: cred })).status).toBe(403);
    const ok = build();
    expect(await handleDeletion(ok.dep, { body: { confirmation: 'excluir', code: '123456' }, credentials: cred })).toEqual({ status: 200, body: { ok: true } });
  });
});

describe('deletion adapters', () => {
  it('SupabaseCodeVerifier and SupabaseUserDeletion use the right endpoints', async () => {
    const { SupabaseCodeVerifier } = await import('@/server/adapters/session/supabase-code-verifier');
    const { SupabaseUserDeletion } = await import('@/server/privileged/user-deletion-supabase');
    const calls: { url: string; init: RequestInit }[] = [];
    const find = vi.fn(async (url: string, init: RequestInit) => (calls.push({ url, init }), new Response('{}', { status: 200 }))) as unknown as typeof fetch;
    expect(await new SupabaseCodeVerifier('https://p', 'pub', find).verify('a@b.com', '123456')).toBe(true);
    expect(calls[0]?.url).toBe('https://p/auth/v1/verify');
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ type: 'email', email: 'a@b.com', token: '123456' });
    expect(await new SupabaseCodeVerifier('https://p', 'pub', find).verify('a@b.com', 'abc')).toBe(false);
    expect(calls).toHaveLength(1);
    await new SupabaseUserDeletion({ url: 'https://p', key: 'SERVICO' }, find).deleteValue(CLAIMS.sub);
    expect(calls[1]).toMatchObject({ url: `https://p/auth/v1/admin/users/${CLAIMS.sub}`, init: { method: 'DELETE' } });
    await expect(new SupabaseUserDeletion({ url: 'https://p', key: 'k' }, find).deleteValue('../x')).rejects.toThrow('invalid id');
    const bad = (async () => new Response('x', { status: 500 })) as unknown as typeof fetch;
    await expect(new SupabaseUserDeletion({ url: 'https://p', key: 'k' }, bad).deleteValue(CLAIMS.sub)).rejects.toThrow('auth_500');
    const denied = new SupabaseCodeVerifier('https://p', 'pub', (async () => new Response('x', { status: 403 })) as unknown as typeof fetch);
    expect(await denied.verify('a@b.com', '123456')).toBe(false);
  });
});
