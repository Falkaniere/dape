import { z } from 'zod';

export const TIPOS_DE_DOCUMENTO = ['fatura_cartao', 'extrato_conta', 'comprovante', 'nota_fiscal', 'outro'] as const;

/** Saída da extração (spec §5): tudo texto copiado do documento; o app interpreta com o core. Opcionais são `T | null`. */
export const esquemaExtracao = z.strictObject({
  tipo_documento: z.enum(TIPOS_DE_DOCUMENTO),
  emissor_texto: z.string().nullable(),
  fechamento_texto: z.string().nullable(),
  vencimento_texto: z.string().nullable(),
  total_texto: z.string().nullable(),
  linhas: z.array(
    z.strictObject({
      data_texto: z.string(),
      descricao: z.string(),
      valor_texto: z.string(),
      natureza: z.enum(['debito', 'credito', 'desconhecida']),
      parcela_texto: z.string().nullable(),
    }),
  ),
  avisos: z.array(z.string()),
});
export type Extracao = z.infer<typeof esquemaExtracao>;
export type LinhaExtraida = Extracao['linhas'][number];

export function jsonSchemaDaExtracao(): Record<string, unknown> {
  const esquema = z.toJSONSchema(esquemaExtracao, { io: 'input' }) as Record<string, unknown>;
  delete esquema['$schema'];
  return esquema;
}
