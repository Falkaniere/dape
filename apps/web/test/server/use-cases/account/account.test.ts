import { describe, expect, it, vi } from 'vitest';
import { cellCsv, entriesExportCsv, exportJson, lineCsv } from '@/server/use-cases/account/export-data';
import type { ExportDependencies } from '@/server/use-cases/account/export-data';
import { deleteAccount } from '@/server/use-cases/account/delete-account';
import type { DeletionDependencies } from '@/server/use-cases/account/delete-account';
import { handleDeletion, handleExport } from '@/server/use-cases/account/gate-account';
import type { Tx } from '@/server/ports/executor-transactional';

const CLAIMS = { sub: 'a1111111-1111-4111-8111-111111111111', email: 'a@b.com', role: 'authenticated' as const };
const cred = { authorization: 'Bearer jwt', cookies: {} };
const join = async (g: AsyncGenerator<string>) => {
  let t = '';
  for await (const p of g) t += p;
  return t;
};

function exportValue(): ExportDependencies & { verifier: { verify: () => Promise<typeof CLAIMS> } } {
  return {
    executor: { withUserTransaction: async (_c, fn) => fn({} as Tx) },
    exportValue: {
      userTables: async () => ['accounts', 'entries'],
      lines: async (_tx, t) => (t === 'accounts' ? [{ id: 'c1', name: 'Itaú' }] : [{ id: 'l1', description: 'Mercado', value_cents: 8490 }]),
      entriesForCsv: async () => [
        { id: 'l1', type: 'expense', date: '2027-03-01', description: 'Mercado, "grande"', category: null, value_cents: 8490, value_total_cents: 8490, installments: 1, source: 'manual', undone_at: null },
        { id: 'l2', type: 'expense', date: '2027-03-02', description: '=HYPERLINK("http://x")', category: 'other', value_cents: 100, value_total_cents: 100, installments: 1, source: 'chat', undone_at: null },
      ],
    },
    clock: { now: () => new Date('2027-03-01T12:00:00Z') },
    verifier: { verify: async () => CLAIMS },
  };
}

describe('exportJson', () => {
  it('generates a valid JSON, table by table, with the export date', async () => {
    const text = await join(exportJson(exportValue(), CLAIMS));
    expect(JSON.parse(text)).toEqual({
      exported_at: '2027-03-01T12:00:00.000Z',
      tables: { accounts: [{ id: 'c1', name: 'Itaú' }], entries: [{ id: 'l1', description: 'Mercado', value_cents: 8490 }] },
    });
  });

  it('is generated in chunks (more than one chunk), not all at once', async () => {
    const pieces: string[] = [];
    for await (const p of exportJson(exportValue(), CLAIMS)) pieces.push(p);
    expect(pieces.length).toBeGreaterThan(2);
  });
});

describe('entries CSV', () => {
  it('header + one line per entry, with escaped quotes and neutralized formulas', async () => {
    const lines = (await join(entriesExportCsv(exportValue(), CLAIMS))).trimEnd().split('\n');
    expect(lines[0]).toBe('id,type,date,description,category,value_cents,value_total_cents,installments,source,undone_at');
    expect(lines[1]).toBe('l1,expense,2027-03-01,"Mercado, ""grande""",,8490,8490,1,manual,');
    expect(lines[2]).toContain("\"'=HYPERLINK(\"\"http://x\"\")\"");
  });

  it('cellCsv: numbers stay as they are; text starting with =,+,-,@ gets an apostrophe', () => {
    expect(cellCsv(-5)).toBe('-5');
    expect(cellCsv('-5 reais')).toBe("'-5 reais");
    expect(cellCsv('@alguem')).toBe("'@alguem");
    expect(cellCsv(null)).toBe('');
    expect(lineCsv({ id: 'a', type: 't', date: 'd', description: 'x;y', category: null, value_cents: 1, value_total_cents: 1, installments: 1, source: 'o', undone_at: null })).toContain('"x;y"');
  });
});

describe('handleExport', () => {
  it('without a session → 401; invalid format → 422; json/csv → file with the right name', async () => {
    const dep = exportValue();
    dep.verifier.verify = async () => { throw new Error('x'); };
    expect(await handleExport(dep, { format: 'json', credentials: cred })).toMatchObject({ type: 'error', response: { status: 401 } });
    const ok = exportValue();
    expect(await handleExport(ok, { format: 'xml', credentials: cred })).toMatchObject({ type: 'error', response: { status: 422 } });
    expect(await handleExport(ok, { format: 'csv', credentials: cred })).toMatchObject({ type: 'file', name: 'dape-entries.csv' });
    expect(await handleExport(ok, { format: null, credentials: cred })).toMatchObject({ type: 'file', name: 'dape-meus-data.json' });
  });
});

function deletion(codeOk = true) {
  const calls: string[] = [];
  const logs: unknown[] = [];
  const dep: DeletionDependencies = {
    codes: { verify: async (email, code) => (calls.push(`code:${email}:${code}`), codeOk) },
    storage: { erase: async () => undefined, erasePrefix: async (p) => void calls.push(`prefix:${p}`) },
    users: { deleteValue: async (id) => void calls.push(`user:${id}`) },
    logger: { info: (e) => void logs.push(e), error: (e) => void logs.push(e) },
  };
  return { dep, calls, logs };
}

describe('deleteAccount', () => {
  it('requires the word "excluir" before anything else', async () => {
    const e = deletion();
    expect(await deleteAccount(e.dep, CLAIMS, { confirmation: 'erase', code: '123456' })).toEqual({ type: 'refused', reason: 'confirmation' });
    expect(e.calls).toEqual([]);
  });

  it('wrong code → refused and NOTHING is deleted', async () => {
    const e = deletion(false);
    expect(await deleteAccount(e.dep, CLAIMS, { confirmation: 'excluir', code: '000000' })).toEqual({ type: 'refused', reason: 'code' });
    expect(e.calls).toEqual(['code:a@b.com:000000']);
  });

  it('without an email in the session it cannot reconfirm', async () => {
    const e = deletion();
    expect(await deleteAccount(e.dep, { sub: CLAIMS.sub, role: 'authenticated' }, { confirmation: 'excluir', code: '123456' })).toEqual({ type: 'refused', reason: 'without_email' });
  });

  it('with everything right: deletes the Storage prefix, then the user, and records only an anonymous counter', async () => {
    const e = deletion();
    expect(await deleteAccount(e.dep, CLAIMS, { confirmation: ' Excluir ', code: '123456' })).toEqual({ type: 'deleted' });
    expect(e.calls).toEqual(['code:a@b.com:123456', `prefix:${CLAIMS.sub}`, `user:${CLAIMS.sub}`]);
    expect(e.logs).toEqual([{ route: 'account/deleted', status: 200, duration_ms: 0 }]);
    expect(JSON.stringify(e.logs)).not.toContain(CLAIMS.sub);
    expect(JSON.stringify(e.logs)).not.toContain('a@b.com');
  });
});

describe('handleDeletion', () => {
  const build = (authenticated = true, codeOk = true) => {
    const e = deletion(codeOk);
    return { e, dep: { deletion: e.dep, verifier: { verify: async () => { if (!authenticated) throw new Error('x'); return CLAIMS; } } } };
  };
  it('401 without a session; 422 with an invalid body or an extra field; 403 with a wrong code; 200 when deleting', async () => {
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
  it('CodeSupabaseVerifier and UserSupabaseDeletion use the right endpoints', async () => {
    const { CodeSupabaseVerifier } = await import('@/server/adapters/session/verifier-code-supabase');
    const { UserSupabaseDeletion } = await import('@/server/privileged/user-supabase-deletion');
    const calls: { url: string; init: RequestInit }[] = [];
    const find = vi.fn(async (url: string, init: RequestInit) => (calls.push({ url, init }), new Response('{}', { status: 200 }))) as unknown as typeof fetch;
    expect(await new CodeSupabaseVerifier('https://p', 'pub', find).verify('a@b.com', '123456')).toBe(true);
    expect(calls[0]?.url).toBe('https://p/auth/v1/verify');
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ type: 'email', email: 'a@b.com', token: '123456' });
    expect(await new CodeSupabaseVerifier('https://p', 'pub', find).verify('a@b.com', 'abc')).toBe(false);
    expect(calls).toHaveLength(1);
    await new UserSupabaseDeletion({ url: 'https://p', key: 'Service' }, find).deleteValue(CLAIMS.sub);
    expect(calls[1]).toMatchObject({ url: `https://p/auth/v1/admin/users/${CLAIMS.sub}`, init: { method: 'DELETE' } });
    await expect(new UserSupabaseDeletion({ url: 'https://p', key: 'k' }, find).deleteValue('../x')).rejects.toThrow('invalid id');
    const bad = (async () => new Response('x', { status: 500 })) as unknown as typeof fetch;
    await expect(new UserSupabaseDeletion({ url: 'https://p', key: 'k' }, bad).deleteValue(CLAIMS.sub)).rejects.toThrow('auth_500');
    const denied = new CodeSupabaseVerifier('https://p', 'pub', (async () => new Response('x', { status: 403 })) as unknown as typeof fetch);
    expect(await denied.verify('a@b.com', '123456')).toBe(false);
  });
});
