import type { ExclusaoDeUsuario } from '../portas/exclusao-de-conta';
import type { ConfiguracaoServiceRole } from './cliente-service-role';

/** `auth.admin.deleteUser` pela API REST, com a chave de serviço. O cascade das tabelas `app` apaga o resto. */
export class ExclusaoDeUsuarioSupabase implements ExclusaoDeUsuario {
  constructor(
    private readonly config: ConfiguracaoServiceRole,
    private readonly buscar: typeof fetch = (...a) => fetch(...a),
  ) {}

  async excluir(userId: string): Promise<void> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) throw new Error('id inválido');
    const r = await this.buscar(`${this.config.url}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${this.config.chave}`, apikey: this.config.chave },
    });
    if (!r.ok) throw new Error(`auth_${r.status}`);
  }
}
