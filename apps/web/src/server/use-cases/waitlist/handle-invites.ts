import { z } from 'zod';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { SessionVerifier } from '../../ports/session-verifier';
import type { InvitesRepository } from '../../ports/waitlist-repository';
import { INVALID_EMAIL, emailField } from '../../validation/email';
import type { ResponseHttp } from '../registry/handle-registry';

export interface InvitesDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  invites: InvitesRepository;
}

const schema = z.strictObject({ email: emailField });

/** POST invites an e-mail, on the list or not; DELETE takes it off the list, with the invitation. */
export async function handleInvites(
  dep: InvitesDependencies,
  req: { method: 'POST' | 'DELETE'; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    if (!(await dep.invites.isAdmin(tx))) return { status: 404, body: { error: { field: 'session', message: 'Não encontrado.' } } };
    const p = schema.safeParse(req.body);
    if (!p.success) return { status: 422, body: { error: { field: 'email', message: INVALID_EMAIL } } };
    if (req.method === 'POST') await dep.invites.invite(tx, p.data.email);
    else await dep.invites.remove(tx, p.data.email);
    return { status: 200, body: { ok: true } };
  });
}
