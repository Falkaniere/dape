import {
  competenciaDe, detectarDuplicatas, faturaDaCompra, feriadosBancariosNacionais, formatarBR, formatarDataBR, gerarParcelas,
  lerDataTexto, lerJurosTexto, lerParcelasTexto, lerValorBR, mesPorExtenso, somarDias, somarMeses,
} from '@dape/core';
import type { Centavos, Competencia, DataCivil, Ppm, Snapshot } from '@dape/core';
import type { Tx } from '../../portas/executor-transacional';
import type { NovaProposta, PersistenciaDeProposta } from '../../portas/repositorio-propostas';
import type { Relogio } from '../../portas/relogio';
import type { RepositorioSnapshot } from '../../portas/repositorio-snapshot';
import { esquemaDadosProposta } from '../../validacao/entrada-lancamento';
import type { DadosProposta, EntradaLancamento } from '../../validacao/entrada-lancamento';

export interface SaidaProposta {
  proposta_id: string;
  status: 'pendente' | 'precisa_de_dados';
  faltando: { campo: string; pergunta: string }[];
  resumo: string;
  efeitos: string[];
  suspeitas_duplicata: string[];
}

export interface DependenciasDeProposta {
  repo: PersistenciaDeProposta;
  snapshot: RepositorioSnapshot;
  relogio: Relogio;
  ids: () => string;
}

export type OrigemDaProposta = 'manual' | 'chat' | 'foto' | 'pdf';
export interface ContextoDoLote {
  loteId?: string | null;
  mensagemId?: string | null;
  parcelaDoDocumento?: { numero: number; total: number } | null;
}

type Faltando = { campo: string; pergunta: string };

const PERGUNTAS = {
  valorImpreciso: 'Preciso do valor exato. Qual é, certinho?',
  valorAmbiguo: 'Não deu para ter certeza do valor. Escreva com vírgula, como 84,90.',
  valorInvalido: 'Não entendi esse valor. Use algo como 84,90 ou 1.800.',
  data: 'Em que dia foi?',
  meio: 'Foi em qual conta ou cartão?',
  destino: 'Para qual conta foi?',
  parcelas: 'Em quantas parcelas? (de 1 a 120)',
  juros: 'Qual é a taxa de juros ao mês?',
  jurosPeriodo: 'Por enquanto só entendo juros ao mês. Qual é a taxa mensal?',
  vinculo: 'A qual cadastro isso se refere?',
  vinculoFatura: 'Qual fatura você pagou?',
  vinculoDivida: 'Qual dívida você pagou?',
  estorno: 'Qual compra você quer estornar?',
} as const;

function formatarTaxa(taxa: Ppm): string {
  const inteiro = Math.floor(taxa / 10_000);
  const fracao = String(taxa % 10_000).padStart(4, '0').replace(/0+$/, '');
  return `${fracao === '' ? inteiro : `${inteiro},${fracao}`}% ao mês`;
}

function quando(data: DataCivil, hoje: DataCivil): string {
  if (data === hoje) return 'hoje';
  if (data === somarDias(hoje, -1)) return 'ontem';
  return formatarDataBR(data);
}

function achar<T extends { id: string }>(lista: readonly T[], id: string | null): T | undefined {
  return id === null ? undefined : lista.find((x) => x.id === id);
}

interface Resolvido {
  dados: DadosProposta;
  faltando: Faltando[];
  efeitos: string[];
  resumo: string;
}

function interpretar(e: EntradaLancamento, s: Snapshot, hoje: DataCivil, origem: OrigemDaProposta, ctx: ContextoDoLote): Resolvido {
  const faltando: Faltando[] = [];
  const efeitos: string[] = [];

  // Valor
  const valorLido = lerValorBR(e.valor_texto);
  let valor: Centavos | null = null;
  if (valorLido.ok) valor = valorLido.valor;
  else faltando.push({ campo: 'valor', pergunta: valorLido.erro === 'impreciso' ? PERGUNTAS.valorImpreciso : valorLido.erro === 'ambiguo' ? PERGUNTAS.valorAmbiguo : PERGUNTAS.valorInvalido });

  // Data
  let data: DataCivil | null = hoje;
  if (e.data_texto !== null && e.data_texto.trim() !== '') {
    const d = lerDataTexto(e.data_texto, hoje, 'passado');
    if (d.ok) data = d.valor;
    else {
      data = null;
      faltando.push({ campo: 'data', pergunta: PERGUNTAS.data });
    }
  }

  // Meio (conta ou cartão), resolvido só entre os registros do próprio usuário: inexistente e alheio dão a mesma resposta
  const original = e.tipo === 'estorno' ? achar(s.lancamentos, e.estorna_lancamento_id) : undefined;
  if (e.tipo === 'estorno' && !original) faltando.push({ campo: 'estorna_lancamento', pergunta: PERGUNTAS.estorno });

  let meioId: string | null = null;
  let meioTipo: 'conta' | 'cartao' | null = null;
  let meioNome = '';
  if (e.tipo === 'estorno') {
    if (original?.cartaoId) [meioId, meioTipo, meioNome] = [original.cartaoId, 'cartao', achar(s.cartoes, original.cartaoId)?.nome ?? ''];
    else if (original?.contaId) [meioId, meioTipo, meioNome] = [original.contaId, 'conta', achar(s.contas, original.contaId)?.nome ?? ''];
  } else {
    const conta = achar(s.contas, e.meio_id);
    const cartao = e.tipo === 'despesa' ? achar(s.cartoes, e.meio_id) : undefined;
    if (conta) [meioId, meioTipo, meioNome] = [conta.id, 'conta', conta.nome];
    else if (cartao) [meioId, meioTipo, meioNome] = [cartao.id, 'cartao', cartao.nome];
    else faltando.push({ campo: 'meio', pergunta: PERGUNTAS.meio });
  }

  // Destino (transferência)
  let destinoId: string | null = null;
  let destinoNome = '';
  if (e.tipo === 'transferencia') {
    const destino = achar(s.contas, e.destino_id);
    if (!destino || destino.id === meioId) faltando.push({ campo: 'destino', pergunta: PERGUNTAS.destino });
    else [destinoId, destinoNome] = [destino.id, destino.nome];
  }

  // Parcelas e juros
  let parcelas = 1;
  if (e.parcelas_texto !== null && e.parcelas_texto.trim() !== '') {
    const p = lerParcelasTexto(e.parcelas_texto);
    if (p.ok) parcelas = p.valor;
    else faltando.push({ campo: 'parcelas', pergunta: PERGUNTAS.parcelas });
  }
  let taxa: Ppm | null = null;
  if (parcelas > 1 && e.juros_texto !== null && e.juros_texto.trim() !== '') {
    const j = lerJurosTexto(e.juros_texto);
    if (j.ok) taxa = j.valor;
    else faltando.push({ campo: 'juros', pergunta: j.erro === 'periodo_nao_suportado' ? PERGUNTAS.jurosPeriodo : PERGUNTAS.juros });
  }

  // Vínculo (fatura, dívida, compromisso, renda, a receber)
  let vinculoTipo: DadosProposta['vinculoTipo'] = null;
  let vinculoId: string | null = null;
  const fatura = e.tipo === 'pagamento_fatura' ? achar(s.faturas, e.vinculo_id) : undefined;
  const divida = e.tipo === 'pagamento_divida' ? achar(s.dividas, e.vinculo_id) : undefined;
  if (e.tipo === 'pagamento_fatura') {
    if (fatura) [vinculoId, vinculoTipo] = [fatura.id, 'fatura'];
    else faltando.push({ campo: 'vinculo', pergunta: PERGUNTAS.vinculoFatura });
  } else if (e.tipo === 'pagamento_divida') {
    if (divida) [vinculoId, vinculoTipo] = [divida.id, 'divida'];
    else faltando.push({ campo: 'vinculo', pergunta: PERGUNTAS.vinculoDivida });
  } else if (e.vinculo_id !== null) {
    const comp = achar(s.compromissos, e.vinculo_id);
    const renda = achar(s.rendas, e.vinculo_id);
    if (comp) [vinculoId, vinculoTipo] = [comp.id, 'compromisso'];
    else if (renda) [vinculoId, vinculoTipo] = [renda.id, 'renda'];
    else faltando.push({ campo: 'vinculo', pergunta: PERGUNTAS.vinculo });
  }

  // Cálculo (tudo pelo core)
  let valorTotal: Centavos | null = valor;
  let efeitoParcelas = '';
  let valorDaParcela = '';
  let textoDeJuros = '';
  if (valor !== null && data !== null && meioTipo !== null && parcelas > 1) {
    const cartao = meioTipo === 'cartao' ? achar(s.cartoes, meioId) : undefined;
    const primeira: Competencia = cartao
      ? faturaDaCompra(data, cartao, s.faturas.filter((f) => f.cartaoId === cartao.id), feriadosBancariosNacionais).competencia
      : competenciaDe(data);
    const g = gerarParcelas({ total: valor, n: parcelas, taxa, primeiraCompetencia: primeira });
    valorTotal = g.valorTotal;
    const ultima = somarMeses(primeira, parcelas - 1);
    valorDaParcela = formatarBR(g.parcelas[0]!.valor);
    textoDeJuros = taxa === null || taxa === 0 ? 'sem juros' : `com juros de ${formatarTaxa(taxa)} (total ${formatarBR(g.valorTotal)})`;
    efeitoParcelas = `${parcelas} parcelas de ${valorDaParcela}, de ${mesPorExtenso(primeira)} a ${mesPorExtenso(ultima)}, ${textoDeJuros}.`;
  }

  // Efeitos legíveis
  if (valor !== null && data !== null && meioTipo !== null) {
    switch (e.tipo) {
      case 'despesa':
        if (meioTipo === 'cartao') {
          const cartao = achar(s.cartoes, meioId)!;
          const f = faturaDaCompra(data, cartao, s.faturas.filter((x) => x.cartaoId === cartao.id), feriadosBancariosNacionais);
          efeitos.push(`Entra na fatura de ${mesPorExtenso(f.competencia)}, que vence em ${formatarDataBR(f.venceEm)}.`);
          if (efeitoParcelas) efeitos.push(efeitoParcelas);
          efeitos.push('Não sai dinheiro da conta agora: o cartão só debita no vencimento da fatura.');
        } else if (parcelas > 1) {
          const comJuros = textoDeJuros.startsWith('com juros') ? `, ${textoDeJuros}` : '';
          efeitos.push(`Sai da conta ${meioNome} em ${parcelas} parcelas de ${valorDaParcela}, a primeira em ${formatarDataBR(data)}${comJuros}.`);
        } else {
          efeitos.push(`Sai da conta ${meioNome} em ${formatarDataBR(data)}.`);
        }
        break;
      case 'receita': efeitos.push(`Entra na conta ${meioNome} em ${formatarDataBR(data)}.`); break;
      case 'transferencia': if (destinoId) efeitos.push(`Sai de ${meioNome} e entra em ${destinoNome} em ${formatarDataBR(data)}.`); break;
      case 'pagamento_fatura': if (fatura) efeitos.push(`Paga a fatura de ${mesPorExtenso(fatura.competencia)}: não é uma despesa nova.`); break;
      case 'pagamento_divida': if (divida) efeitos.push(`Reduz a dívida ${divida.descricao} em ${formatarDataBR(data)}.`); break;
      case 'estorno': efeitos.push('Devolve o valor ao mesmo meio da compra original.'); break;
    }
  }
  if (e.terceiro_apelido !== null && e.terceiro_apelido.trim() !== '' && valor !== null) {
    efeitos.push(`Vou anotar que ${e.terceiro_apelido.trim()} te deve ${formatarBR(valor)}, sem data combinada: não entra no Mapa até você combinar data e valor.`);
  }

  // Resumo: "R$ 84,90 · Mercado · hoje · Conta Itaú"
  const partes = [
    valor === null ? null : parcelas > 1 ? `${formatarBR(valor)} em ${parcelas}x` : formatarBR(valor),
    e.descricao.trim() || null,
    data === null ? null : quando(data, hoje),
    meioNome || null,
  ].filter((p): p is string => p !== null);

  const dados: DadosProposta = {
    tipo: e.tipo, valor, valorTotal, descricao: e.descricao.trim(), data, meioId, meioTipo, destinoId, parcelas, jurosPpm: taxa,
    categoria: e.categoria, estornaId: original?.id ?? null, vinculoId, vinculoTipo,
    terceiroApelido: e.terceiro_apelido === null || e.terceiro_apelido.trim() === '' ? null : e.terceiro_apelido.trim(),
    origem, kind: 'lancamento', propostaDoLancamentoId: null, parcelaDoDocumento: ctx.parcelaDoDocumento ?? null,
  };
  return { dados, faltando, efeitos, resumo: partes.join(' · ') };
}

function descreverSuspeita(tipo: string, l: Snapshot['lancamentos'][number]): string {
  const base = `"${l.descricao}" de ${formatarBR(l.valorTotal)} em ${formatarDataBR(l.data)}`;
  if (tipo === 'mesmo_id_externo') return `Já existe um lançamento com o mesmo código do banco: ${base}.`;
  if (tipo === 'parcela_conhecida') return `Essa parcela já está lançada em ${base}.`;
  return `Parece com ${base}.`;
}

/**
 * Compartilhado pelo formulário manual e pela IA. Interpreta tudo com o core, calcula os efeitos, detecta duplicatas
 * e grava a proposta como `pendente` (não afeta o Mapa). Se falta dado, devolve `precisa_de_dados` com perguntas.
 */
export async function criarProposta(
  dep: DependenciasDeProposta,
  tx: Tx,
  entrada: EntradaLancamento,
  origem: OrigemDaProposta,
  contexto: ContextoDoLote = {},
): Promise<SaidaProposta> {
  const { snapshot } = await dep.snapshot.carregar(tx);
  const hoje = dep.relogio.hoje();
  const r = interpretar(entrada, snapshot, hoje, origem, contexto);

  let suspeitaDeId: string | null = null;
  const suspeitas: string[] = [];
  const d = r.dados;
  if ((d.tipo === 'despesa' || d.tipo === 'receita') && d.valorTotal !== null && d.data !== null && d.meioId !== null && (d.parcelas === 1 || d.parcelaDoDocumento !== null)) {
    const achadas = detectarDuplicatas(
      {
        valor: (d.valorTotal) as Centavos, data: d.data as DataCivil, contaId: d.meioTipo === 'conta' ? d.meioId : null,
        cartaoId: d.meioTipo === 'cartao' ? d.meioId : null, origem, idExterno: null, parcela: d.parcelaDoDocumento,
      },
      snapshot.lancamentos,
      snapshot.parcelas,
    );
    for (const s of achadas) {
      const l = snapshot.lancamentos.find((x) => x.id === s.lancamentoId);
      if (l) suspeitas.push(descreverSuspeita(s.tipo, l));
    }
    suspeitaDeId = achadas[0]?.lancamentoId ?? null;
  }

  const id = dep.ids();
  const linha: NovaProposta = {
    id, dados: esquemaDadosProposta.parse(d), camposFaltantes: r.faltando.map((f) => f.campo), suspeitaDuplicataDe: suspeitaDeId,
    loteId: contexto.loteId ?? null, mensagemId: contexto.mensagemId ?? null,
  };
  await dep.repo.inserir(tx, linha);

  if (d.terceiroApelido !== null && d.valor !== null) {
    await dep.repo.inserir(tx, {
      id: dep.ids(),
      dados: esquemaDadosProposta.parse({ ...d, kind: 'a_receber', propostaDoLancamentoId: id }),
      camposFaltantes: [], suspeitaDuplicataDe: null, loteId: contexto.loteId ?? null, mensagemId: contexto.mensagemId ?? null,
    });
  }

  return {
    proposta_id: id,
    status: r.faltando.length > 0 ? 'precisa_de_dados' : 'pendente',
    faltando: r.faltando, resumo: r.resumo, efeitos: r.efeitos, suspeitas_duplicata: suspeitas,
  };
}
