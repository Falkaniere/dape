import { readFileSync, writeFileSync } from 'node:fs';
import { dataCivil, somarDias } from '@dape/core';

/**
 * Anonimização local de extratos e faturas em texto (spec §5): troca nomes e estabelecimentos, desloca as datas por um
 * número fixo de dias e mantém valores e estrutura. Roda só na máquina do autor; a saída nunca vai para o git.
 */

export interface OpcoesDeAnonimizacao {
  /** Nomes de pessoas (e variações) a trocar por "Pessoa N". */
  nomes: readonly string[];
  deslocamentoDias: number;
  /** Ano usado para datas escritas como dd/mm, só para o cálculo do deslocamento. */
  anoDeReferencia: number;
}

const PADRAO_DE_LINHA = /^(\s*)(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)(\s+)(.+?)(\s+-?\s*(?:R\$\s*)?-?\d[\d.]*,\d{2}\s*[CD]?)\s*$/;
const DATA_COMPLETA = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g;
const DATA_CURTA = /(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/g;
const DATA_ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const TELEFONE = /\(?\b\d{2}\)?\s?9?\d{4}-?\d{4}\b/g;

const pad = (n: number): string => String(n).padStart(2, '0');

function deslocar(ano: number, mes: number, dia: number, dias: number): { ano: number; mes: number; dia: number } | null {
  try {
    const nova = somarDias(dataCivil(`${ano}-${pad(mes)}-${pad(dia)}`), dias);
    return { ano: Number(nova.slice(0, 4)), mes: Number(nova.slice(5, 7)), dia: Number(nova.slice(8, 10)) };
  } catch {
    return null;
  }
}

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function anonimizar(texto: string, opcoes: OpcoesDeAnonimizacao): string {
  const estabelecimentos = new Map<string, string>();
  const falso = (descricao: string): string => {
    const chave = descricao.trim().toUpperCase();
    if (!estabelecimentos.has(chave)) estabelecimentos.set(chave, `ESTABELECIMENTO ${pad(estabelecimentos.size + 1)}`);
    return estabelecimentos.get(chave) as string;
  };

  // 1) estabelecimentos nas linhas de lançamento (antes de mexer em datas, para o padrão ainda casar)
  let saida = texto
    .split('\n')
    .map((linha) => linha.replace(PADRAO_DE_LINHA, (_t, ind: string, data: string, esp: string, desc: string, valor: string) => `${ind}${data}${esp}${falso(desc)}${valor}`))
    .join('\n');

  // 2) nomes de pessoas
  opcoes.nomes.forEach((nome, i) => {
    if (nome.trim() === '') return;
    saida = saida.replace(new RegExp(`(?<![\\p{L}\\d])${escapar(nome.trim())}(?![\\p{L}\\d])`, 'giu'), `Pessoa ${i + 1}`);
  });

  // 3) documentos e contatos (antes das datas: o CNPJ tem barra)
  saida = saida.replace(CNPJ, '00.000.000/0000-00').replace(CPF, '000.000.000-00').replace(EMAIL, 'pessoa@exemplo.com').replace(TELEFONE, '(00) 00000-0000');

  // 4) datas, todas pelo mesmo deslocamento
  saida = saida
    .replace(DATA_COMPLETA, (t, d: string, m: string, a: string) => {
      const n = deslocar(Number(a), Number(m), Number(d), opcoes.deslocamentoDias);
      return n === null ? t : `${pad(n.dia)}/${pad(n.mes)}/${n.ano}`;
    })
    .replace(DATA_ISO, (t, a: string, m: string, d: string) => {
      const n = deslocar(Number(a), Number(m), Number(d), opcoes.deslocamentoDias);
      return n === null ? t : `${n.ano}-${pad(n.mes)}-${pad(n.dia)}`;
    })
    .replace(DATA_CURTA, (t, d: string, m: string) => {
      const n = deslocar(opcoes.anoDeReferencia, Number(m), Number(d), opcoes.deslocamentoDias);
      return n === null ? t : `${pad(n.dia)}/${pad(n.mes)}`;
    });
  return saida;
}

function principal(argv: readonly string[]): number {
  const valor = (nome: string): string | undefined => argv[argv.indexOf(nome) + 1];
  const [entrada, saida] = [valor('--entrada'), valor('--saida')];
  if (argv.includes('--help') || !entrada || !saida) {
    process.stdout.write('Uso: pnpm anonimizar --entrada <arquivo.txt> --saida <arquivo.txt> [--nomes "Ana Silva,Ana"] [--dias 37] [--ano 2027]\n');
    return argv.includes('--help') ? 0 : 2;
  }
  const nomes = (valor('--nomes') ?? '').split(',').map((n) => n.trim()).filter((n) => n !== '');
  writeFileSync(saida, anonimizar(readFileSync(entrada, 'utf8'), { nomes, deslocamentoDias: Number(valor('--dias') ?? 37), anoDeReferencia: Number(valor('--ano') ?? 2027) }));
  return 0;
}

if (process.argv[1]?.endsWith('anonimizar.ts')) process.exitCode = principal(process.argv.slice(2));
