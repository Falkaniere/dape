import type { z } from 'zod';
import type { ResponseHttp } from '../registry/handle-registry';

/** 422 that names the first field with a problem. */
export function invalidBody(error: z.ZodError): ResponseHttp {
  const issue = error.issues[0];
  const field = issue?.code === 'unrecognized_keys' ? (issue.keys[0] ?? 'body') : String(issue?.path[0] ?? 'body');
  return { status: 422, body: { error: { field, message: `Confira o campo "${field}".` } } };
}

export const INVALID_CATEGORY: ResponseHttp = { status: 422, body: { error: { field: 'category', message: 'Escreva um nome de até 40 letras para a categoria.' } } };
