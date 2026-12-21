import type { StoragePrivileged } from '../ports/storage';
import { DOCUMENTS_BUCKET } from '../adapters/storage/storage-supabase';
import type { ConfigurationServiceRole } from './client-service-role';

/** Storage removal with the service key. Never returns or logs the key. */
export class StorageServiceRole implements StoragePrivileged {
  constructor(
    private readonly config: ConfigurationServiceRole,
    private readonly find: typeof fetch = (...a) => fetch(...a),
  ) {}

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.config.key}`, apikey: this.config.key, 'Content-Type': 'application/json' };
  }

  async erase(paths: readonly string[]): Promise<void> {
    if (paths.length === 0) return;
    const r = await this.find(`${this.config.url}/storage/v1/object/${DOCUMENTS_BUCKET}`, {
      method: 'DELETE', headers: this.headers(), body: JSON.stringify({ prefixes: paths }),
    });
    if (!r.ok) throw new Error(`storage_${r.status}`);
  }

  async erasePrefix(prefix: string): Promise<void> {
    const r = await this.find(`${this.config.url}/storage/v1/object/list/${DOCUMENTS_BUCKET}`, {
      method: 'POST', headers: this.headers(), body: JSON.stringify({ prefix: prefix, limit: 1000 }),
    });
    if (!r.ok) throw new Error(`storage_${r.status}`);
    const objects = (await r.json()) as { name: string }[];
    await this.erase(objects.map((o) => `${prefix.replace(/\/$/, '')}/${o.name}`));
  }
}
