import { describe, expect, it, vi } from 'vitest';
import { celulaCsv, exportarCsvDeLancamentos, exportarJson, linhaCsv } from '@/server/casos-de-uso/conta/exportar-dados';
import type { DependenciasDaExportacao } from '@/server/casos-de-uso/conta/exportar-dados';
import { excluirConta } from '@/server/casos-de-uso/conta/excluir-conta';
import type { DependenciasDaExclusao } from '@/server/casos-de-uso/conta/excluir-conta';
import { tratarExclusao, tratarExportacao } from '@/server/casos-de-uso/conta/portao-conta';
import type { Tx } from '@/server/portas/executor-transacional';

const CLAIMS = { sub: 'a1111111-1111-4111-8111-111111111111', email: 'a@b.com', role: 'authenticated' as const };
const cred = { authorization: 'Bearer jwt', cookies: {} };
const juntar = async (g: AsyncGenerator<string>) => {
  let t = '';
  for await (const p of g) t += p;
  return t;
};

function exportacao(): DependenciasDaExportacao & { verificador: { verificar: () => Promise<typeof CLAIMS> } } {
  return {
    executor: { comTransacaoDoUsuario: async (_c, fn) => fn({} as Tx) },
    exportacao: {
      tabelasDoUsuario: async () => ['contas', 'lancamentos'],
      linhas: async (_tx, t) => (t === 'contas' ? [{ id: 'c1', nome: 'Itaú' }] : [{ id: 'l1', descricao: 'Mercado', valor_centavos: 8490 }]),
      lancamentosParaCsv: async () => [
        { id: 'l1', tipo: 'despesa', data: '2027-03-01', descricao: 'Mercado, "grande"', categoria: null, valor_centavos: 8490, valor_total_centavos: 8490, parcelas: 1, origem: 'manual', desfeito_em: null },
        { id: 'l2', tipo: 'despesa', data: '2027-03-02', descricao: '=HYPERLINK("http://x")', categoria: 'outros', valor_centavos: 100, valor_total_centavos: 100, parcelas: 1, origem: 'chat', desfeito_em: null },
      ],
    },
    relogio: { agora: () => new Date('2027-03-01T12:00:00Z') },
    verificador: { verificar: async () => CLAIMS },
  };
}

describe('exportarJson', () => {
  it('gera um JSON válido, tabela por tabela, com a data da exportação', async () => {
    const texto = await juntar(exportarJson(exportacao(), CLAIMS));
    expect(JSON.parse(texto)).toEqual({
      exportado_em: '2027-03-01T12:00:00.000Z',
      tabelas: { contas: [{ id: 'c1', nome: 'Itaú' }], lancamentos: [{ id: 'l1', descricao: 'Mercado', valor_centavos: 8490 }] },
    });
  });

  it('é gerado aos pedaços (mais de um pedaço), não de uma vez', async () => {
    const pedacos: string[] = [];
    for await (const p of exportarJson(exportacao(), CLAIMS)) pedacos.push(p);
    expect(pedacos.length).toBeGreaterThan(2);
  });
});

describe('CSV de lançamentos', () => {
  it('cabeçalho + uma linha por lançamento, com aspas escapadas e fórmulas neutralizadas', async () => {
    const linhas = (await juntar(exportarCsvDeLancamentos(exportacao(), CLAIMS))).trimEnd().split('\n');
    expect(linhas[0]).toBe('id,tipo,data,descricao,categoria,valor_centavos,valor_total_centavos,parcelas,origem,desfeito_em');
    expect(linhas[1]).toBe('l1,despesa,2027-03-01,"Mercado, ""grande""",,8490,8490,1,manual,');
    expect(linhas[2]).toContain("\"'=HYPERLINK(\"\"http://x\"\")\"");
  });

  it('celulaCsv: números ficam como estão; texto começando com =,+,-,@ ganha apóstrofo', () => {
    expect(celulaCsv(-5)).toBe('-5');
    expect(celulaCsv('-5 reais')).toBe("'-5 reais");
    expect(celulaCsv('@alguem')).toBe("'@alguem");
    expect(celulaCsv(null)).toBe('');
    expect(linhaCsv({ id: 'a', tipo: 't', data: 'd', descricao: 'x;y', categoria: null, valor_centavos: 1, valor_total_centavos: 1, parcelas: 1, origem: 'o', desfeito_em: null })).toContain('"x;y"');
  });
});

describe('tratarExportacao', () => {
  it('sem sessão → 401; formato inválido → 422; json/csv → arquivo com o nome certo', async () => {
    const dep = exportacao();
    dep.verificador.verificar = async () => { throw new Error('x'); };
    expect(await tratarExportacao(dep, { formato: 'json', credenciais: cred })).toMatchObject({ tipo: 'erro', resposta: { status: 401 } });
    const ok = exportacao();
    expect(await tratarExportacao(ok, { formato: 'xml', credenciais: cred })).toMatchObject({ tipo: 'erro', resposta: { status: 422 } });
    expect(await tratarExportacao(ok, { formato: 'csv', credenciais: cred })).toMatchObject({ tipo: 'arquivo', nome: 'dape-lancamentos.csv' });
    expect(await tratarExportacao(ok, { formato: null, credenciais: cred })).toMatchObject({ tipo: 'arquivo', nome: 'dape-meus-dados.json' });
  });
});

function exclusao(codigoOk = true) {
  const chamadas: string[] = [];
  const logs: unknown[] = [];
  const dep: DependenciasDaExclusao = {
    codigos: { verificar: async (email, codigo) => (chamadas.push(`codigo:${email}:${codigo}`), codigoOk) },
    armazenamento: { apagar: async () => undefined, apagarPrefixo: async (p) => void chamadas.push(`prefixo:${p}`) },
    usuarios: { excluir: async (id) => void chamadas.push(`usuario:${id}`) },
    logger: { info: (e) => void logs.push(e), erro: (e) => void logs.push(e) },
  };
  return { dep, chamadas, logs };
}

describe('excluirConta', () => {
  it('exige a palavra "excluir" antes de qualquer coisa', async () => {
    const e = exclusao();
    expect(await excluirConta(e.dep, CLAIMS, { confirmacao: 'apagar', codigo: '123456' })).toEqual({ tipo: 'recusada', motivo: 'confirmacao' });
    expect(e.chamadas).toEqual([]);
  });

  it('código errado → recusada e NADA é apagado', async () => {
    const e = exclusao(false);
    expect(await excluirConta(e.dep, CLAIMS, { confirmacao: 'excluir', codigo: '000000' })).toEqual({ tipo: 'recusada', motivo: 'codigo' });
    expect(e.chamadas).toEqual(['codigo:a@b.com:000000']);
  });

  it('sem e-mail na sessão não dá para reconfirmar', async () => {
    const e = exclusao();
    expect(await excluirConta(e.dep, { sub: CLAIMS.sub, role: 'authenticated' }, { confirmacao: 'excluir', codigo: '123456' })).toEqual({ tipo: 'recusada', motivo: 'sem_email' });
  });

  it('com tudo certo: apaga o prefixo do Storage, depois o usuário, e registra só um contador anônimo', async () => {
    const e = exclusao();
    expect(await excluirConta(e.dep, CLAIMS, { confirmacao: ' Excluir ', codigo: '123456' })).toEqual({ tipo: 'excluida' });
    expect(e.chamadas).toEqual(['codigo:a@b.com:123456', `prefixo:${CLAIMS.sub}`, `usuario:${CLAIMS.sub}`]);
    expect(e.logs).toEqual([{ rota: 'conta/excluida', status: 200, duracao_ms: 0 }]);
    expect(JSON.stringify(e.logs)).not.toContain(CLAIMS.sub);
    expect(JSON.stringify(e.logs)).not.toContain('a@b.com');
  });
});

describe('tratarExclusao', () => {
  const montar = (autenticado = true, codigoOk = true) => {
    const e = exclusao(codigoOk);
    return { e, dep: { exclusao: e.dep, verificador: { verificar: async () => { if (!autenticado) throw new Error('x'); return CLAIMS; } } } };
  };
  it('401 sem sessão; 422 com corpo inválido ou campo extra; 403 com código errado; 200 ao excluir', async () => {
    expect((await tratarExclusao(montar(false).dep, { corpo: {}, credenciais: cred })).status).toBe(401);
    expect((await tratarExclusao(montar().dep, { corpo: { confirmacao: 'excluir' }, credenciais: cred })).status).toBe(422);
    expect((await tratarExclusao(montar().dep, { corpo: { confirmacao: 'excluir', codigo: '1', user_id: 'x' }, credenciais: cred })).status).toBe(422);
    expect((await tratarExclusao(montar().dep, { corpo: { confirmacao: 'x', codigo: '123456' }, credenciais: cred })).status).toBe(422);
    expect((await tratarExclusao(montar(true, false).dep, { corpo: { confirmacao: 'excluir', codigo: '123456' }, credenciais: cred })).status).toBe(403);
    const ok = montar();
    expect(await tratarExclusao(ok.dep, { corpo: { confirmacao: 'excluir', codigo: '123456' }, credenciais: cred })).toEqual({ status: 200, corpo: { ok: true } });
  });
});

describe('adaptadores da exclusão', () => {
  it('VerificadorDeCodigoSupabase e ExclusaoDeUsuarioSupabase usam os endpoints certos', async () => {
    const { VerificadorDeCodigoSupabase } = await import('@/server/adaptadores/sessao/verificador-codigo-supabase');
    const { ExclusaoDeUsuarioSupabase } = await import('@/server/privilegiado/exclusao-de-usuario-supabase');
    const chamadas: { url: string; init: RequestInit }[] = [];
    const buscar = vi.fn(async (url: string, init: RequestInit) => (chamadas.push({ url, init }), new Response('{}', { status: 200 }))) as unknown as typeof fetch;
    expect(await new VerificadorDeCodigoSupabase('https://p', 'pub', buscar).verificar('a@b.com', '123456')).toBe(true);
    expect(chamadas[0]?.url).toBe('https://p/auth/v1/verify');
    expect(JSON.parse(chamadas[0]?.init.body as string)).toEqual({ type: 'email', email: 'a@b.com', token: '123456' });
    expect(await new VerificadorDeCodigoSupabase('https://p', 'pub', buscar).verificar('a@b.com', 'abc')).toBe(false);
    expect(chamadas).toHaveLength(1);
    await new ExclusaoDeUsuarioSupabase({ url: 'https://p', chave: 'SERVICO' }, buscar).excluir(CLAIMS.sub);
    expect(chamadas[1]).toMatchObject({ url: `https://p/auth/v1/admin/users/${CLAIMS.sub}`, init: { method: 'DELETE' } });
    await expect(new ExclusaoDeUsuarioSupabase({ url: 'https://p', chave: 'k' }, buscar).excluir('../x')).rejects.toThrow('id inválido');
    const ruim = (async () => new Response('x', { status: 500 })) as unknown as typeof fetch;
    await expect(new ExclusaoDeUsuarioSupabase({ url: 'https://p', chave: 'k' }, ruim).excluir(CLAIMS.sub)).rejects.toThrow('auth_500');
    const negado = new VerificadorDeCodigoSupabase('https://p', 'pub', (async () => new Response('x', { status: 403 })) as unknown as typeof fetch);
    expect(await negado.verificar('a@b.com', '123456')).toBe(false);
  });
});
