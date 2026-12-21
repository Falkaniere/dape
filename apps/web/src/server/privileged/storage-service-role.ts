import type { PrivilegedStorage } from '../ports/storage';
import { BUCKET_DOCUMENTS } from '../adapters/storage/supabase-storage';
import type { ServiceRoleConfig } from './client-service-role';

/** Storage removal with the service key. Never returns or logs the key. */
export class ServiceRoleStorage implements PrivilegedStorage {
  constructor(
    private readonly config: ServiceRoleConfig,
    private readonly find: typeof fetch = (...a) => fetch(...a),
  ) {}

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.config.key}`, apikey: this.config.key, 'Content-Type': 'application/json' };
  }

  async deleteValue(paths: readonly string[]): Promise<void> {
    if (paths.length === 0) return;
    const r = await this.find(`${this.config.url}/storage/v1/object/${BUCKET_DOCUMENTS}`, {
      method: 'DELETE', headers: this.headers(), body: JSON.stringify({ prefixes: paths }),
    });
    if (!r.ok) throw new Error(`storage_${r.status}`);
  }

  async deletePrefix(prefix: string): Promise<void> {
    const r = await this.find(`${this.config.url}/storage/v1/object/list/${BUCKET_DOCUMENTS}`, {
      method: 'POST', headers: this.headers(), body: JSON.stringify({ prefix: prefix, limit: 1000 }),
    });
    if (!r.ok) throw new Error(`storage_${r.status}`);
    const objects = (await r.json()) as { name: string }[];
    await this.deleteValue(objects.map((o) => `${prefix.replace(/\/$/, '')}/${o.name}`));
  }
}
