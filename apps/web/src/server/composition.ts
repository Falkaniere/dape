import { createConnection } from './adapters/db/connection';
import { PostgresDbTransactionExecutor } from './adapters/db/with-user-db-transaction';
import { RegistryRepositoryDrizzle } from './adapters/db/registry-repository-drizzle';
import { OperationRepositorySql } from './adapters/db/operation-repository-sql';
import { createEnvironmentVerifier } from './adapters/session/jwks-verifier';
import type { HandlerDependencies } from './use-cases/registry/handle-registry';
import type { ProposalsHandlerDependencies } from './use-cases/proposals/proposals-handler';
import { TransactionsRepositoryDrizzle } from './adapters/db/transactions-repository-drizzle';
import { ProposalsRepositoryDrizzle } from './adapters/db/proposals-repository-drizzle';
import { PreferencesRepositoryDrizzle } from './adapters/db/preferences-repository-drizzle';
import { AiUsageRepositorySql } from './adapters/db/ai-usage-repository-sql';
import type { ConsentDependencies } from './use-cases/ai/handle-consent';
import type { PreferencesDependencies } from './use-cases/save-map-preferences';
import type { CategoryCeilingDependencies } from './use-cases/spending/save-category-ceiling';
import { CategoryCeilingsRepositoryDrizzle } from './adapters/db/category-ceilings-repository-drizzle';
import type { MapHandlerDependencies } from './use-cases/map-handler';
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

let mapDependenciesCache: MapHandlerDependencies | undefined;

export function mapDependencies(): MapHandlerDependencies {
  if (mapDependenciesCache) return mapDependenciesCache;
  const base = handlerDependencies();
  mapDependenciesCache = {
    executor: base.executor, verifier: base.verifier, clock: base.clock,
    snapshot: new SnapshotRepositoryDrizzle(), preferences: new PreferencesRepositoryDrizzle(),
  };
  return mapDependenciesCache;
}

export function preferencesDependencies(): PreferencesDependencies {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, preferences: mapDependencies().preferences };
}

export function categoryCeilingDependencies(): CategoryCeilingDependencies {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, ids: base.ids, ceilings: new CategoryCeilingsRepositoryDrizzle() };
}

export function consentDependencies(): ConsentDependencies {
  const base = handlerDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, usage: new AiUsageRepositorySql() };
}
