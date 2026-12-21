import { createConnection } from '../adapters/db/connection';
import type { PurgeDependencies } from '../use-cases/documents/purge-files';
import { ServiceRoleStorage } from './storage-service-role';
import { readServiceRoleConfig } from './client-service-role';
import { PurgeRepositorySql } from './purge-repository-sql';

let single: PurgeDependencies | undefined;

/** Purge composition (single, lazy). The service key is only read here. */
export function purgeDependencies(): PurgeDependencies {
  if (single) return single;
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is not set');
  single = { purge: new PurgeRepositorySql(createConnection(url, 2)), storage: new ServiceRoleStorage(readServiceRoleConfig()) };
  return single;
}
