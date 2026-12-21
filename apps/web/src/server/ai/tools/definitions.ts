import { z } from 'zod';
import type { DefinitionTool } from '../../ports/client-ai';
import { schemaInputEntry } from '../../validation/input-entry';

/** Result returned to the model as `tool_result`. An error comes with a short instruction on what to do. */
export type ResultTool = { content: string; error: boolean };

export const MAP_QUESTIONS = ['summary', 'exit_month', 'spending_daily', 'month_cash', 'debts', 'spending_for_date'] as const;
export const LISTING_TYPES = ['all', 'accounts', 'cards', 'commitments', 'debts', 'incomes'] as const;

export const schemaQueryMap = z.strictObject({
  question: z.enum(MAP_QUESTIONS),
  period_text: z.string().nullable(),
  date_target_text: z.string().nullable(),
});

export const schemaSimulatePurchase = z.strictObject({
  value_text: z.string(),
  installments_text: z.string().nullable(),
  interest_text: z.string().nullable(),
  method_id: z.string().nullable(),
  date_text: z.string().nullable(),
});

export const schemaListAccounts = z.strictObject({ type: z.enum(LISTING_TYPES) });

export const TOOLS_NAMES = ['propose_entry', 'query_map', 'simulate_purchase', 'list_accounts'] as const;
export type ToolName = (typeof TOOLS_NAMES)[number];

const Descriptions: Record<ToolName, string> = {
  propose_entry:
    'Cria uma PROPOSTA de lançamento (nada é gravado até o usuário confirmar). Copie valores, datas, parcelas e juros literalmente como o usuário escreveu, em texto. Não calcule nada.',
  query_map:
    'Lê o mapa do usuário já calculado pelo app: resumo, mês de saída, gasto diário, caixa de um mês, dívidas ou o gasto diário para sair até uma data. Devolve frases prontas; não refaça contas.',
  simulate_purchase:
    'Simula uma compra hipotética e compara antes e depois (mês de saída, gasto diário, meses com caixa negativo). Não grava nada. Valores e parcelas em texto, como o usuário escreveu.',
  list_accounts:
    'Lista nomes, ids e dados cadastrais de contas, cartões, compromissos, dívidas e rendas. Não devolve saldos. Use para achar o id certo antes de propor um lançamento.',
};

const Schemas = {
  propose_entry: schemaInputEntry,
  query_map: schemaQueryMap,
  simulate_purchase: schemaSimulatePurchase,
  list_accounts: schemaListAccounts,
} as const;

export function toolJsonSchema(name: ToolName): Record<string, unknown> {
  const schema = z.toJSONSchema(Schemas[name], { io: 'input' }) as Record<string, unknown>;
  delete schema['$schema'];
  return schema;
}

/** The four tools, with `strict: true`. Fixed order and content: they are part of the cacheable prefix. */
export function toolsDefinitions(): DefinitionTool[] {
  return TOOLS_NAMES.map((name) => ({ name: name, description: Descriptions[name], input_schema: toolJsonSchema(name), strict: true }));
}

export function inputError(name: ToolName): ResultTool {
  return { error: true, content: `Entrada inválida para ${name}. Revise os campos e chame de novo, copiando os valores como o usuário escreveu.` };
}

export function resultOk(value: unknown): ResultTool {
  return { error: false, content: typeof value === 'string' ? value : JSON.stringify(value) };
}
