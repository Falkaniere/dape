import { createConnection } from '../adapters/db/connection';
import type { PurgeDependencies } from '../use-cases/documents/purge-files';
import { StorageServiceRole } from './storage-service-role';
import { parseConfigurationServiceRole } from './client-service-role';
import { RepositoryPurgeSql } from './repository-purge-sql';

let unique: PurgeDependencies | undefined;

/** Purge composition (single, lazy). The service key is only read here. */
export function purgeDependencies(): PurgeDependencies {
  if (unique) return unique;
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is not set');
  unique = { purge: new RepositoryPurgeSql(createConnection(url, 2)), storage: new StorageServiceRole(parseConfigurationServiceRole()) };
  return unique;
}
