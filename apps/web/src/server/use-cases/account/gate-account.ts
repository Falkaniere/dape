import { z } from 'zod';
import { requestGetUser } from '../request-get-user';
import type { RequestCredentials } from '../request-get-user';
import type { ResponseHttp } from '../registries/handle-registry';
import type { VerifierSession } from '../../ports/verifier-session';
import { entriesExportCsv, exportJson } from './export-data';
import type { ExportDependencies } from './export-data';
import { deleteAccount } from './delete-account';
import type { DeletionDependencies } from './delete-account';

const WITHOUT_SESSION: ResponseHttp = { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

export type ExportResponse =
  | { type: 'error'; response: ResponseHttp }
  | { type: 'file'; name: string; contentType: string; pieces: AsyncGenerator<string> };

/** GET /api/account/export?format=json|csv. The file is generated in chunks; nothing is written to disk. */
export async function handleExport(
  dep: ExportDependencies & { verifier: VerifierSession },
  req: { format: string | null; credentials: RequestCredentials },
): Promise<ExportResponse> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return { type: 'error', response: WITHOUT_SESSION };
  if (req.format === 'csv') return { type: 'file', name: 'dape-entries.csv', contentType: 'text/csv; charset=utf-8', pieces: entriesExportCsv(dep, claims) };
  if (req.format === 'json' || req.format === null) return { type: 'file', name: 'dape-meus-data.json', contentType: 'application/json; charset=utf-8', pieces: exportJson(dep, claims) };
  return { type: 'error', response: { status: 422, body: { error: { field: 'format', message: 'Escolha json ou csv.' } } } };
}

const deletionBody = z.strictObject({ confirmation: z.string().max(40), code: z.string().max(12) });
const Messages = {
  confirmation: 'Digite a palavra "excluir" para confirmar.',
  without_email: 'Sua conta não tem e-mail para receber o código. Fale com o suporte.',
  code: 'Esse código não confere ou já venceu. Peça um novo.',
} as const;

/** POST /api/account/delete. Irreversible: requires "excluir" typed and the OTP code from the session's email. */
export async function handleDeletion(
  dep: { deletion: DeletionDependencies; verifier: VerifierSession },
  req: { body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  const body = deletionBody.safeParse(req.body);
  if (!body.success) return { status: 422, body: { error: { field: 'confirmation', message: Messages.confirmation } } };
  const r = await deleteAccount(dep.deletion, claims, body.data);
  if (r.type === 'deleted') return { status: 200, body: { ok: true } };
  return { status: r.reason === 'code' ? 403 : 422, body: { error: { field: r.reason, message: Messages[r.reason] } } };
}
