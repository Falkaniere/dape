import { describe, expect, it } from 'vitest';
import { dataCivil } from '@dape/core';
import { validarCadastro } from '@/server/validacao/cadastros';

const hoje = dataCivil('2027-01-05');
const CONTA = '11111111-1111-4111-8111-111111111111';
const CHAVE = '01890000-0000-7000-8000-000000000001';
const v = (tipo: string, corpo: Record<string, unknown>) => validarCadastro(tipo, { idempotency_key: CHAVE, ...corpo }, hoje);

describe('validarCadastro', () => {
  it('conta: aplica os padrões de caixa/posição pelo tipo', () => {
    const r = v('contas', { nome: 'Reserva', tipo: 'reserva' });
    expect(r).toMatchObject({ ok: true, valor: { tipo: 'contas', nome: 'Reserva', conta: 'reserva', entraNoCaixa: false, entraNaPosicao: true } });
    expect(v('contas', { nome: 'Itaú', tipo: 'corrente' })).toMatchObject({ ok: true, valor: { entraNoCaixa: true, entraNaPosicao: true } });
  });

  it('cartão com dia_fechamento 32 → 422 com mensagem amigável', () => {
    const r = v('cartoes', { nome: 'Itaú', dia_fechamento: 32, dia_vencimento: 10, conta_pagamento_id: CONTA });
    expect(r).toMatchObject({ ok: false, erro: { campo: 'dia_fechamento' } });
    expect(JSON.stringify(r)).toContain('entre 1 e 31');
  });

  it('renda variável sem piso → pergunta o mínimo', () => {
    const r = v('rendas', { tipo: 'variavel', conta_id: CONTA });
    expect(r).toMatchObject({ ok: false, erro: { campo: 'piso_texto', mensagem: 'Qual o mínimo que você costuma receber?' } });
  });

  it('renda fixa lê o valor em centavos e exige o dia', () => {
    const r = v('rendas', { tipo: 'fixa', valor_texto: 'R$ 5.200', dia: 5, conta_id: CONTA });
    expect(r).toMatchObject({ ok: true, valor: { tipo: 'rendas', renda: 'fixa', valor: 520000, dia: 5, inicio: '2027-01-05' } });
    expect(v('rendas', { tipo: 'fixa', valor_texto: '5200', conta_id: CONTA })).toMatchObject({ ok: false, erro: { campo: 'dia' } });
  });

  it('renda variável com piso 0 é aceita (piso zero não entra na projeção)', () => {
    expect(v('rendas', { tipo: 'variavel', piso_texto: '0', conta_id: CONTA })).toMatchObject({ ok: true, valor: { piso: 0 } });
  });

  it('valor impreciso ou ambíguo vira pergunta, não palpite', () => {
    expect(v('compromissos', { descricao: 'Luz', valor_texto: 'uns 80', recorrencia: 'mensal', dia_vencimento: 18 })).toMatchObject({
      ok: false, erro: { campo: 'valor_texto' },
    });
    const amb = v('compromissos', { descricao: 'Luz', valor_texto: '84.90', recorrencia: 'mensal', dia_vencimento: 18 });
    expect(JSON.stringify(amb)).toContain('84,90');
  });

  it('compromisso anual exige o mês', () => {
    expect(v('compromissos', { descricao: 'IPVA', valor_texto: '600', recorrencia: 'anual', dia_vencimento: 20 })).toMatchObject({ ok: false, erro: { campo: 'mes_vencimento' } });
    expect(v('compromissos', { descricao: 'IPVA', valor_texto: '600', recorrencia: 'anual', dia_vencimento: 20, mes_vencimento: 3 })).toMatchObject({ ok: true });
  });

  it('dívida: taxa e pagamento são lidos pelo core', () => {
    const r = v('dividas', { tipo: 'rotativo', credor: 'Itaú', taxa_texto: '14,5% ao mês', pagamento_planejado_texto: '300', saldo_texto: '3.000' });
    expect(r).toMatchObject({ ok: true, valor: { taxa: 145000, pagamentoPlanejado: 30000, saldo: 300000 } });
    expect(v('dividas', { tipo: 'rotativo', credor: 'Itaú', taxa_texto: '12% ao ano' })).toMatchObject({ ok: false, erro: { campo: 'taxa_texto' } });
  });

  it('saldo informado aceita zero e negativo (cheque especial)', () => {
    expect(v('saldos', { conta_id: CONTA, valor_texto: '0' })).toMatchObject({ ok: true, valor: { valor: 0 } });
    expect(v('saldos', { conta_id: CONTA, valor_texto: '150', negativo: true })).toMatchObject({ ok: true, valor: { valor: -15000 } });
    expect(v('saldos', { valor_texto: '150' })).toMatchObject({ ok: false });
    expect(v('saldos', { conta_id: CONTA, divida_id: CONTA, valor_texto: '150' })).toMatchObject({ ok: false });
  });

  it('o corpo com user_id é rejeitado (schema strict)', () => {
    const r = v('contas', { nome: 'X', tipo: 'corrente', user_id: '22222222-2222-4222-8222-222222222222' });
    expect(r).toMatchObject({ ok: false, erro: { campo: 'user_id' } });
  });

  it('idempotency_key é obrigatória e precisa ser UUID', () => {
    expect(validarCadastro('contas', { nome: 'X', tipo: 'corrente' }, hoje)).toMatchObject({ ok: false, erro: { campo: 'idempotency_key' } });
    expect(validarCadastro('contas', { nome: 'X', tipo: 'corrente', idempotency_key: 'abc' }, hoje)).toMatchObject({ ok: false });
  });

  it('arquivar e tipo desconhecido', () => {
    expect(v('arquivar', { tipo: 'conta', id: CONTA })).toMatchObject({ ok: true, valor: { tipo: 'arquivar', alvo: 'conta', id: CONTA } });
    expect(v('banana', {})).toMatchObject({ ok: false, erro: { campo: 'tipo' } });
  });
});
