import type { UserDeletion } from '../ports/account-deletion';
import type { ConfigurationServiceRole } from './client-service-role';

/** `auth.admin.deleteUser` through the REST API, with the service key. The cascade of the `app` tables deletes the rest. */
export class UserSupabaseDeletion implements UserDeletion {
  constructor(
    private readonly config: ConfigurationServiceRole,
    private readonly find: typeof fetch = (...a) => fetch(...a),
  ) {}

  async deleteValue(userId: string): Promise<void> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) throw new Error('invalid id');
    const r = await this.find(`${this.config.url}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${this.config.key}`, apikey: this.config.key },
    });
    if (!r.ok) throw new Error(`auth_${r.status}`);
  }
}
