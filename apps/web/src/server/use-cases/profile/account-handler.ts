import { z } from 'zod';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import type { SessionVerifier } from '../../ports/session-verifier';
import { exportTransactionsCsv, exportJson } from './export-data';
import type { ExportDependencies } from './export-data';
import { deleteProfile } from './delete-profile';
import type { DeletionDependencies } from './delete-profile';

const WITHOUT_SESSION: ResponseHttp = { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

export type ExportResponse =
  | { type: 'error'; response: ResponseHttp }
  | { type: 'file'; name: string; contentType: string; chunks: AsyncGenerator<string> };

/** GET /api/profile/export?format=json|csv. The file is generated in chunks; nothing is written to disk. */
export async function handleExport(
  dep: ExportDependencies & { verifier: SessionVerifier },
  req: { format: string | null; credentials: RequestCredentials },
): Promise<ExportResponse> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { type: 'error', response: WITHOUT_SESSION };
  if (req.format === 'csv') return { type: 'file', name: 'dape-lancamentos.csv', contentType: 'text/csv; charset=utf-8', chunks: exportTransactionsCsv(dep, claims) };
  if (req.format === 'json' || req.format === null) return { type: 'file', name: 'dape-meus-data.json', contentType: 'application/json; charset=utf-8', chunks: exportJson(dep, claims) };
  return { type: 'error', response: { status: 422, body: { error: { field: 'format', message: 'Escolha json ou csv.' } } } };
}

const deletionBody = z.strictObject({ confirmation: z.string().max(40), code: z.string().max(12) });
const MESSAGES = {
  confirmation: 'Digite a palavra "excluir" para confirmar.',
  no_email: 'Sua conta não tem e-mail para receber o código. Fale com o suporte.',
  code: 'Esse código não confere ou já venceu. Peça um novo.',
  subscription: 'Não consegui cancelar sua assinatura agora, então nada foi excluído. Tente de novo daqui a pouco.',
} as const;

/** POST /api/profile/delete. Irreversible: requires the typed "excluir" and the OTP code of the session e-mail. */
export async function handleDeletion(
  dep: { deletion: DeletionDependencies; verifier: SessionVerifier },
  req: { body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  const body = deletionBody.safeParse(req.body);
  if (!body.success) return { status: 422, body: { error: { field: 'confirmation', message: MESSAGES.confirmation } } };
  const r = await deleteProfile(dep.deletion, claims, body.data);
  if (r.type === 'deleted') return { status: 200, body: { ok: true } };
  return { status: r.reason === 'code' ? 403 : r.reason === 'subscription' ? 502 : 422, body: { error: { field: r.reason, message: MESSAGES[r.reason] } } };
}
