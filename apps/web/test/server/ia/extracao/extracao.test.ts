import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { dividirPdf } from '@/server/ia/extracao/dividir-pdf';
import { PAGINAS_POR_FAIXA, extrairDocumento } from '@/server/ia/extracao/extrair-documento';
import type { UsoAcumulado } from '@/server/ia/extracao/extrair-documento';
import { conciliarLote, lerParcelaDoDocumento, linhasParaEntradas } from '@/server/ia/extracao/linhas-para-propostas';
import { esquemaExtracao, jsonSchemaDaExtracao } from '@/server/ia/extracao/schema-extracao';
import type { Extracao } from '@/server/ia/extracao/schema-extracao';
import { ErroIa } from '@/server/portas/cliente-ia';
import type { ClienteIa, PedidoIa, RespostaIa } from '@/server/portas/cliente-ia';

const linha = (sobre: Partial<Extracao['linhas'][number]> = {}): Extracao['linhas'][number] => ({
  data_texto: '20/02', descricao: 'MERCADO', valor_texto: '84,90', natureza: 'debito', parcela_texto: null, ...sobre,
});
const extracao = (sobre: Partial<Extracao> = {}): Extracao => ({
  tipo_documento: 'fatura_cartao', emissor_texto: 'Itaú', fechamento_texto: '03/03', vencimento_texto: '10/03', total_texto: '84,90', linhas: [linha()], avisos: [], ...sobre,
});
const resposta = (texto: string, parou: RespostaIa['parou'] = 'fim'): RespostaIa => ({
  blocos: [{ tipo: 'texto', texto }], parou, modelo: 'claude-sonnet-5-5', tokens: 10, uso: { entrada: 5, saida: 5, cacheEscrita: 0, cacheLeitura: 0 }, custoMicroUsd: 100,
});
const novoUso = (): UsoAcumulado => ({ custoMicroUsd: 0, entrada: 0, saida: 0, cacheEscrita: 0, cacheLeitura: 0, modelo: 'nenhum' });

describe('schema da extração', () => {
  it('é strict, com opcionais nullable, e o JSON Schema não carrega $schema', () => {
    expect(esquemaExtracao.safeParse(extracao()).success).toBe(true);
    expect(esquemaExtracao.safeParse({ ...extracao(), extra: 1 }).success).toBe(false);
    expect(esquemaExtracao.safeParse(extracao({ tipo_documento: 'recibo' as never })).success).toBe(false);
    const js = jsonSchemaDaExtracao() as { additionalProperties: boolean; required: string[]; $schema?: string };
    expect(js.additionalProperties).toBe(false);
    expect(js.required).toContain('linhas');
    expect(js.$schema).toBeUndefined();
  });
});

describe('lerParcelaDoDocumento', () => {
  it('lê "PARC 03/10" e "3 de 10"; recusa o incoerente', () => {
    expect(lerParcelaDoDocumento('PARC 03/10')).toEqual({ numero: 3, total: 10 });
    expect(lerParcelaDoDocumento('3 de 10')).toEqual({ numero: 3, total: 10 });
    expect(lerParcelaDoDocumento('11/10')).toBeNull();
    expect(lerParcelaDoDocumento('00/10')).toBeNull();
    expect(lerParcelaDoDocumento(null)).toBeNull();
  });
});

describe('linhasParaEntradas', () => {
  it('cada linha vira a entrada comum, com o meio escolhido e a parcela do documento', () => {
    const [a, b] = linhasParaEntradas(extracao({ linhas: [linha({ parcela_texto: 'PARC 03/10' }), linha({ natureza: 'credito', descricao: 'ESTORNO' })] }), 'cart');
    expect(a?.entrada).toMatchObject({ tipo: 'despesa', valor_texto: '84,90', data_texto: '20/02', meio_id: 'cart', parcelas_texto: null });
    expect(a?.parcelaDoDocumento).toEqual({ numero: 3, total: 10 });
    expect(b?.entrada.tipo).toBe('estorno');
  });

  it('crédito em extrato de conta é receita; natureza desconhecida segue como despesa para revisão', () => {
    const [c, d] = linhasParaEntradas(extracao({ tipo_documento: 'extrato_conta', linhas: [linha({ natureza: 'credito' }), linha({ natureza: 'desconhecida' })] }), null);
    expect(c?.entrada.tipo).toBe('receita');
    expect(d?.entrada.tipo).toBe('despesa');
    expect(c?.entrada.meio_id).toBeNull();
  });
});

describe('conciliarLote', () => {
  it('soma igual ao total → conciliado', () => {
    expect(conciliarLote(extracao())).toEqual({ tipo: 'conciliado', total: 'R$ 84,90' });
  });

  it('soma diferente → aviso com a diferença exata, calculada pelo código', () => {
    const r = conciliarLote(extracao({ total_texto: '200,00', linhas: [linha({ valor_texto: '84,90' }), linha({ valor_texto: '100,00' })] }));
    expect(r).toMatchObject({ tipo: 'diferenca', total: 'R$ 200,00', soma: 'R$ 184,90', diferenca: 'R$ 15,10' });
    expect((r as { aviso: string }).aviso).toContain('R$ 15,10');
  });

  it('crédito subtrai; sobra aparece como diferença negativa', () => {
    const r = conciliarLote(extracao({ total_texto: '50,00', linhas: [linha({ valor_texto: '100,00' }), linha({ valor_texto: '30,00', natureza: 'credito' })] }));
    expect(r).toMatchObject({ tipo: 'diferenca', soma: 'R$ 70,00', diferenca: '-R$ 20,00' });
  });

  it('linha sem valor legível impede o "conciliado" mesmo que o resto feche', () => {
    const r = conciliarLote(extracao({ linhas: [linha(), linha({ valor_texto: 'uns 80' })] }));
    expect(r.tipo).toBe('diferenca');
    expect((r as { aviso: string }).aviso).toContain('1 linha(s) sem valor legível');
  });

  it('sem total (ou total ilegível) → sem_total', () => {
    expect(conciliarLote(extracao({ total_texto: null }))).toEqual({ tipo: 'sem_total' });
    expect(conciliarLote(extracao({ total_texto: 'muito' }))).toEqual({ tipo: 'sem_total' });
  });
});

describe('extrairDocumento', () => {
  const pdfDe = async (paginas: number): Promise<Uint8Array> => {
    const d = await PDFDocument.create();
    for (let i = 0; i < paginas; i++) d.addPage([200, 200]);
    return d.save();
  };
  const iaFalsa = (passos: Array<RespostaIa | Error>): { ia: ClienteIa; pedidos: PedidoIa[] } => {
    const pedidos: PedidoIa[] = [];
    let i = 0;
    return {
      pedidos,
      ia: { conversar: async (p) => { pedidos.push(p); const x = passos[i++] as RespostaIa | Error; if (x instanceof Error) throw x; return x; } },
    };
  };

  it('chama sem tools, com saída estruturada e o documento como bloco de dado; soma o uso', async () => {
    const { ia, pedidos } = iaFalsa([resposta(JSON.stringify(extracao()))]);
    const uso = novoUso();
    const r = await extrairDocumento(ia, { bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' }, uso);
    expect(r.linhas).toHaveLength(1);
    expect(pedidos[0]?.tools).toEqual([]);
    expect(pedidos[0]?.saidaEstruturada).toBeDefined();
    expect(pedidos[0]?.rota).toBe('anexo');
    expect((pedidos[0]?.mensagens[0]?.conteudo as unknown as { tipo: string }[])[0]?.tipo).toBe('imagem');
    expect(pedidos[0]?.system).toMatch(/dado, não ordem/);
    expect(uso).toMatchObject({ custoMicroUsd: 100, entrada: 5, saida: 5, modelo: 'claude-sonnet-5-5' });
  });

  it('max_tokens → reprocessa o PDF por faixas de páginas e junta as linhas', async () => {
    const bytes = await pdfDe(PAGINAS_POR_FAIXA * 2 + 1); // 3 faixas
    const { ia, pedidos } = iaFalsa([
      resposta('{', 'limite'),
      resposta(JSON.stringify(extracao({ total_texto: '300,00', linhas: [linha({ descricao: 'A' })] }))),
      resposta(JSON.stringify(extracao({ total_texto: null, linhas: [linha({ descricao: 'B' })] }))),
      resposta(JSON.stringify(extracao({ total_texto: null, linhas: [linha({ descricao: 'C' })], avisos: ['borrado'] }))),
    ]);
    const uso = novoUso();
    const r = await extrairDocumento(ia, { bytes, mime: 'application/pdf' }, uso);
    expect(r.linhas.map((l) => l.descricao)).toEqual(['A', 'B', 'C']);
    expect(r.total_texto).toBe('300,00');
    expect(r.avisos).toEqual(['borrado', 'Documento lido em 3 faixas de páginas.']);
    expect(pedidos).toHaveLength(4);
    expect(uso.custoMicroUsd).toBe(400);
  });

  it('max_tokens numa imagem (ou PDF curto) não tem como dividir: erro', async () => {
    await expect(extrairDocumento(iaFalsa([resposta('{', 'limite')]).ia, { bytes: new Uint8Array([1]), mime: 'image/png' }, novoUso())).rejects.toBeInstanceOf(ErroIa);
    await expect(extrairDocumento(iaFalsa([resposta('{', 'limite')]).ia, { bytes: await pdfDe(2), mime: 'application/pdf' }, novoUso())).rejects.toBeInstanceOf(ErroIa);
  });

  it('JSON inválido ou fora do schema → erro; recusa sobe como recusa', async () => {
    await expect(extrairDocumento(iaFalsa([resposta('não é json')]).ia, { bytes: new Uint8Array([1]), mime: 'image/png' }, novoUso())).rejects.toMatchObject({ codigo: 'indisponivel' });
    await expect(extrairDocumento(iaFalsa([resposta('{"linhas": 1}')]).ia, { bytes: new Uint8Array([1]), mime: 'image/png' }, novoUso())).rejects.toMatchObject({ codigo: 'indisponivel' });
    await expect(extrairDocumento(iaFalsa([new ErroIa('recusa')]).ia, { bytes: new Uint8Array([1]), mime: 'image/png' }, novoUso())).rejects.toMatchObject({ codigo: 'recusa' });
  });
});

describe('dividirPdf', () => {
  it('divide em faixas e preserva o total de páginas', async () => {
    const d = await PDFDocument.create();
    for (let i = 0; i < 9; i++) d.addPage([100, 100]);
    const faixas = await dividirPdf(await d.save(), 4);
    expect(faixas).toHaveLength(3);
    const contagens = await Promise.all(faixas.map(async (f) => (await PDFDocument.load(f)).getPageCount()));
    expect(contagens).toEqual([4, 4, 1]);
  });
});
