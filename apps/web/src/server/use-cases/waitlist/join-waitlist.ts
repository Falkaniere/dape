import { z } from 'zod';
import type { VisitorDbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { SignupRepository } from '../../ports/waitlist-repository';
import { INVALID_EMAIL, emailField } from '../../validation/email';
import type { ResponseHttp } from '../registry/handle-registry';

export interface JoinWaitlistDependencies {
  executor: VisitorDbTransactionExecutor;
  signup: Pick<SignupRepository, 'join'>;
  /** Whether this address may try again now. */
  allow: (address: string) => boolean;
}

/** `website` is a field no person sees: only a robot fills it. */
const schema = z.strictObject({ email: emailField, website: z.string().optional() });

/** The answer never says whether the e-mail was already on the list. */
export async function joinWaitlist(dep: JoinWaitlistDependencies, req: { body: unknown; address: string }): Promise<ResponseHttp> {
  const p = schema.safeParse(req.body);
  if (!p.success) return { status: 422, body: { error: { field: 'email', message: INVALID_EMAIL } } };
  if (p.data.website) return { status: 200, body: { ok: true } };
  if (!dep.allow(req.address)) return { status: 429, body: { error: { field: 'email', message: 'Muitas tentativas seguidas. Espere um minuto e tente de novo.' } } };
  await dep.executor.withVisitorDbTransaction((tx) => dep.signup.join(tx, p.data.email));
  return { status: 200, body: { ok: true } };
}
