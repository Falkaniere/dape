import { describe, expect, it } from 'vitest';
import { tratarCadastro } from '@/server/casos-de-uso/cadastros/tratar-cadastro';
import { portaoFalso } from './falsos';

const CHAVE = '01890000-0000-7000-8000-000000000001';
const bom = { authorization: 'Bearer bom', cookies: {} };
const CONTA = '11111111-1111-4111-8111-111111111111';

describe('tratarCadastro', () => {
  it('sem sessão → 401 e nada é gravado', async () => {
    const { dep, linhas } = portaoFalso();
    const r = await tratarCadastro(dep, { tipo: 'contas', corpo: { idempotency_key: CHAVE, nome: 'X', tipo: 'corrente' }, credenciais: { authorization: null, cookies: {} }, chaveDoCabecalho: null });
    expect(r.status).toBe(401);
    expect(linhas).toEqual([]);
  });

  it('cartão com dia_fechamento 32 → 422 com mensagem amigável, sem transação', async () => {
    const { dep, chamadasDoExecutor } = portaoFalso();
    const r = await tratarCadastro(dep, { tipo: 'cartoes', corpo: { idempotency_key: CHAVE, nome: 'I', dia_fechamento: 32, dia_vencimento: 10, conta_pagamento_id: CONTA }, credenciais: bom, chaveDoCabecalho: null });
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.corpo)).toContain('entre 1 e 31');
    expect(chamadasDoExecutor).toEqual([]);
  });

  it('renda variável sem piso → 422 perguntando o mínimo', async () => {
    const { dep } = portaoFalso();
    const r = await tratarCadastro(dep, { tipo: 'rendas', corpo: { idempotency_key: CHAVE, tipo: 'variavel', conta_id: CONTA }, credenciais: bom, chaveDoCabecalho: null });
    expect(r).toEqual({ status: 422, corpo: { erro: { campo: 'piso_texto', mensagem: 'Qual o mínimo que você costuma receber?' } } });
  });

  it('corpo com user_id é rejeitado (strict)', async () => {
    const { dep, linhas } = portaoFalso();
    const r = await tratarCadastro(dep, { tipo: 'contas', corpo: { idempotency_key: CHAVE, nome: 'X', tipo: 'corrente', user_id: CONTA }, credenciais: bom, chaveDoCabecalho: null });
    expect(r.status).toBe(422);
    expect(linhas).toEqual([]);
  });

  it('cria com 201, escreve em transação com lock, registra idempotência e evento', async () => {
    const { dep, linhas, eventos, chamadasDoExecutor } = portaoFalso();
    const r = await tratarCadastro(dep, { tipo: 'contas', corpo: { idempotency_key: CHAVE, nome: 'Itaú', tipo: 'corrente' }, credenciais: bom, chaveDoCabecalho: null });
    expect(r).toEqual({ status: 201, corpo: { id: 'id-1' } });
    expect(linhas).toHaveLength(1);
    expect(eventos).toEqual([['criar', 'contas', 'id-1']]);
    expect(chamadasDoExecutor).toEqual([{ sub: CONTA, escrita: true }]);
  });

  it('a mesma idempotency_key duas vezes devolve o mesmo id e cria uma linha só', async () => {
    const { dep, linhas } = portaoFalso();
    const req = { tipo: 'contas', corpo: { idempotency_key: CHAVE, nome: 'Itaú', tipo: 'corrente' }, credenciais: bom, chaveDoCabecalho: null };
    const a = await tratarCadastro(dep, req);
    const b = await tratarCadastro(dep, req);
    expect((b.corpo as { id: string }).id).toBe((a.corpo as { id: string }).id);
    expect(b.corpo).toMatchObject({ repetido: true });
    expect(linhas).toHaveLength(1);
  });

  it('aceita a chave pelo cabeçalho Idempotency-Key', async () => {
    const { dep, idempotencias } = portaoFalso();
    await tratarCadastro(dep, { tipo: 'contas', corpo: { nome: 'Itaú', tipo: 'corrente' }, credenciais: bom, chaveDoCabecalho: CHAVE });
    expect(idempotencias.has(CHAVE)).toBe(true);
  });

  it('arquivar id inexistente → 404 com a mesma resposta para id de outro usuário', async () => {
    const { dep } = portaoFalso([]);
    const r = await tratarCadastro(dep, { tipo: 'arquivar', corpo: { idempotency_key: CHAVE, tipo: 'conta', id: CONTA }, credenciais: bom, chaveDoCabecalho: null });
    expect(r).toEqual({ status: 404, corpo: { erro: { campo: 'id', mensagem: 'Não encontrei isso.' } } });
  });

  it('arquivar registra o evento "arquivar"', async () => {
    const { dep, eventos } = portaoFalso([CONTA]);
    const r = await tratarCadastro(dep, { tipo: 'arquivar', corpo: { idempotency_key: CHAVE, tipo: 'conta', id: CONTA }, credenciais: bom, chaveDoCabecalho: null });
    expect(r.status).toBe(201);
    expect(eventos).toEqual([['arquivar', 'conta', CONTA]]);
  });
});
