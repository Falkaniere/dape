import { ExportRepositorySql } from './adapters/db/export-repository-sql';
import type { ExportDependencies } from './use-cases/profile/export-data';
import { handlerDependencies } from './composition';
import type { SessionVerifier } from './ports/session-verifier';

let single: (ExportDependencies & { verifier: SessionVerifier }) | undefined;

export function exportDependencies(): ExportDependencies & { verifier: SessionVerifier } {
  if (single) return single;
  const base = handlerDependencies();
  single = { executor: base.executor, exportValue: new ExportRepositorySql(), clock: base.clock, verifier: base.verifier };
  return single;
}
