import { RepositoryExportSql } from './adapters/db/repository-export-sql';
import type { ExportDependencies } from './use-cases/account/export-data';
import { gateDependencies } from './composition';
import type { VerifierSession } from './ports/verifier-session';

let unique: (ExportDependencies & { verifier: VerifierSession }) | undefined;

export function exportDependencies(): ExportDependencies & { verifier: VerifierSession } {
  if (unique) return unique;
  const base = gateDependencies();
  unique = { executor: base.executor, exportValue: new RepositoryExportSql(), clock: base.clock, verifier: base.verifier };
  return unique;
}
