import { PostgresDbTransactionExecutor } from './adapters/db/with-user-db-transaction';
import { createConnection } from './adapters/db/connection';
import { WaitlistRepositorySql } from './adapters/db/waitlist-repository-sql';
import { handlerDependencies } from './composition';
import { SlidingWindow } from './infra/rate-limit';
import type { VisitorDbTransactionExecutor } from './ports/db-transaction-executor';
import type { SignupRepository } from './ports/waitlist-repository';
import type { InvitesDependencies } from './use-cases/waitlist/handle-invites';
import type { JoinWaitlistDependencies } from './use-cases/waitlist/join-waitlist';

const ATTEMPTS_BY_MINUTE = 5;

let visitor: (JoinWaitlistDependencies & { executor: VisitorDbTransactionExecutor; signup: SignupRepository }) | undefined;

/** Screens and route open to who has no session. */
export function signupDependencies() {
  if (visitor) return visitor;
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is not set');
  const window = new SlidingWindow(ATTEMPTS_BY_MINUTE);
  visitor = {
    executor: new PostgresDbTransactionExecutor(createConnection(url, 2)),
    signup: new WaitlistRepositorySql(),
    allow: (address) => window.tryValue(address, Date.now()),
  };
  return visitor;
}

export function invitesDependencies(): InvitesDependencies {
  const { executor, verifier } = handlerDependencies();
  return { executor, verifier, invites: new WaitlistRepositorySql() };
}
