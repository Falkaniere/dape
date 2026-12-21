import { createConnection } from './adapters/db/connection';
import { ExecutorTransactionalPostgres } from './adapters/db/with-user-transaction';
import { RepositoryRegistriesDrizzle } from './adapters/db/repository-registries-drizzle';
import { RepositoryOperationSql } from './adapters/db/repository-operation-sql';
import { environmentCreateVerifier } from './adapters/session/verifier-jwks';
import type { GateDependencies } from './use-cases/registries/handle-registry';
import type { ProposalsGateDependencies } from './use-cases/proposals/gate-proposals';
import { RepositoryEntriesDrizzle } from './adapters/db/repository-entries-drizzle';
import { RepositoryProposalsDrizzle } from './adapters/db/repository-proposals-drizzle';
import { RepositoryPreferencesDrizzle } from './adapters/db/repository-preferences-drizzle';
import { RepositoryUsageAiSql } from './adapters/db/repository-usage-ai-sql';
import type { ConsentDependencies } from './use-cases/ai/handle-consent';
import type { PreferencesDependencies } from './use-cases/map-save-preferences';
import type { MapGateDependencies } from './use-cases/gate-map';
import { RepositorySnapshotDrizzle } from './adapters/db/repository-snapshot-drizzle';
import { newId } from './infra/ids';
import { ClockSaoPaulo } from './infra/clock-sao-paulo';

/** Composition root: wires ports to adapters, once per process and only on first use. */
let dependencies: GateDependencies | undefined;

export function gateDependencies(): GateDependencies {
  if (dependencies) return dependencies;
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is not set');
  dependencies = {
    executor: new ExecutorTransactionalPostgres(createConnection(url)),
    verifier: environmentCreateVerifier(),
    // DAPE_CLOCK_FIXED (yyyy-mm-ddThh:mm:ssZ) exists only for the deterministic e2e tests; in production it stays undefined.
    clock: new ClockSaoPaulo(process.env['DAPE_CLOCK_FIXED'] ? () => new Date(process.env['DAPE_CLOCK_FIXED'] as string) : undefined),
    ids: newId,
    repo: new RepositoryRegistriesDrizzle(),
    operation: new RepositoryOperationSql(),
  };
  return dependencies;
}

let proposalsDependencies: ProposalsGateDependencies | undefined;

export function proposalsGateDependencies(): ProposalsGateDependencies {
  if (proposalsDependencies) return proposalsDependencies;
  const base = gateDependencies();
  proposalsDependencies = {
    executor: base.executor, verifier: base.verifier, operation: base.operation, clock: base.clock, ids: base.ids,
    proposals: new RepositoryProposalsDrizzle(), entries: new RepositoryEntriesDrizzle(), snapshot: new RepositorySnapshotDrizzle(),
  };
  return proposalsDependencies;
}

let mapDependenciesCache: MapGateDependencies | undefined;

export function mapDependencies(): MapGateDependencies {
  if (mapDependenciesCache) return mapDependenciesCache;
  const base = gateDependencies();
  mapDependenciesCache = {
    executor: base.executor, verifier: base.verifier, clock: base.clock,
    snapshot: new RepositorySnapshotDrizzle(), preferences: new RepositoryPreferencesDrizzle(),
  };
  return mapDependenciesCache;
}

export function preferencesDependencies(): PreferencesDependencies {
  const base = gateDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, preferences: mapDependencies().preferences };
}

export function consentDependencies(): ConsentDependencies {
  const base = gateDependencies();
  return { executor: base.executor, verifier: base.verifier, operation: base.operation, usage: new RepositoryUsageAiSql() };
}
