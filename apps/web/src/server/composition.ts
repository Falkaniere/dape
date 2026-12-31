import { createConnection } from './adapters/db/connection';
import { PostgresDbTransactionExecutor } from './adapters/db/with-user-db-transaction';
import { RegistryRepositoryDrizzle } from './adapters/db/registry-repository-drizzle';
import { OperationRepositorySql } from './adapters/db/operation-repository-sql';
import { createEnvironmentVerifier } from './adapters/session/jwks-verifier';
import type { HandlerDependencies } from './use-cases/registry/handle-registry';
import type { ProposalsHandlerDependencies } from './use-cases/proposals/proposals-handler';
import { TransactionsRepositoryDrizzle } from './adapters/db/transactions-repository-drizzle';
import { ProposalsRepositoryDrizzle } from './adapters/db/proposals-repository-drizzle';
import { AiUsageRepositorySql } from './adapters/db/ai-usage-repository-sql';
import type { MoveReserveDependencies } from './use-cases/registry/move-reserve';
import type { CardDaysDependencies } from './use-cases/registry/correct-card-days';
import { CardDaysRepositoryDrizzle } from './adapters/db/card-days-repository-drizzle';
import type { EditBillDependencies } from './use-cases/bills/edit-bill';
import { BillChangesRepositoryDrizzle } from './adapters/db/bill-changes-repository-drizzle';
import type { ConsentDependencies } from './use-cases/ai/handle-consent';
import type { ChangeDiscrepancyDependencies } from './use-cases/spending/change-discrepancy';
import type { DiscrepanciesRepository } from './ports/discrepancies-repository';
import { DiscrepanciesRepositoryDrizzle } from './adapters/db/discrepancies-repository-drizzle';
import type { CategoryCeilingDependencies } from './use-cases/spending/save-category-ceiling';
import { CategoryCeilingsRepositoryDrizzle } from './adapters/db/category-ceilings-repository-drizzle';
import { SnapshotRepositoryDrizzle } from './adapters/db/snapshot-repository-drizzle';
import { newId } from './infra/ids';
import { SaoPauloClock } from './infra/sao-paulo-clock';

/** Composition root: wires ports to adapters, once per process and only on first use. */
let dependencies: HandlerDependencies | undefined;

export function handlerDependencies(): HandlerDependencies {
  if (dependencies) return dependencies;
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is not set');
  dependencies = {
    executor: new PostgresDbTransactionExecutor(createConnection(url)),
    verifier: createEnvironmentVerifier(),
    // DAPE_RELOGIO_FIXO (yyyy-mm-ddThh:mm:ssZ) exists only for deterministic e2e tests; in production it stays undefined.
    clock: new SaoPauloClock(process.env['DAPE_RELOGIO_FIXO'] ? () => new Date(process.env['DAPE_RELOGIO_FIXO'] as string) : undefined),
    ids: newId,
    repo: new RegistryRepositoryDrizzle(),
    operation: new OperationRepositorySql(),
  };
  return dependencies;
}

let proposalsDependencies: ProposalsHandlerDependencies | undefined;

export function proposalsHandlerDependencies(): ProposalsHandlerDependencies {
  if (proposalsDependencies) return proposalsDependencies;
  const base = handlerDependencies();
  proposalsDependencies = {
    executor: base.executor, verifier: base.verifier, operation: base.operation, clock: base.clock, ids: base.ids,
    proposals: new ProposalsRepositoryDrizzle(), transactions: new TransactionsRepositoryDrizzle(), snapshot: new SnapshotRepositoryDrizzle(),
  };
  return proposalsDependencies;
}

export function moveReserveDependencies(): MoveReserveDependencies {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, clock: base.clock, ids: base.ids, repo: base.repo, snapshot: new SnapshotRepositoryDrizzle() };
}

export function cardDaysDependencies(): CardDaysDependencies {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, clock: base.clock, ids: base.ids, snapshot: new SnapshotRepositoryDrizzle(), cardDays: new CardDaysRepositoryDrizzle() };
}

export function editBillDependencies(): EditBillDependencies {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, clock: base.clock, ids: base.ids, snapshot: new SnapshotRepositoryDrizzle(), changes: new BillChangesRepositoryDrizzle() };
}

export function discrepancyDependencies(): ChangeDiscrepancyDependencies & { discrepancies: DiscrepanciesRepository } {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, discrepancies: new DiscrepanciesRepositoryDrizzle() };
}

export function categoryCeilingDependencies(): CategoryCeilingDependencies {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, ids: base.ids, ceilings: new CategoryCeilingsRepositoryDrizzle() };
}

export function consentDependencies(): ConsentDependencies {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, usage: new AiUsageRepositorySql() };
}
