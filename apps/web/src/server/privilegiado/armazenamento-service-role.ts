import type { ArmazenamentoPrivilegiado } from '../portas/armazenamento';
import { BUCKET_DE_DOCUMENTOS } from '../adaptadores/storage/armazenamento-supabase';
import type { ConfiguracaoServiceRole } from './cliente-service-role';

/** Remoção no Storage com a chave de serviço. Nunca devolve nem loga a chave. */
export class ArmazenamentoServiceRole implements ArmazenamentoPrivilegiado {
  constructor(
    private readonly config: ConfiguracaoServiceRole,
    private readonly buscar: typeof fetch = (...a) => fetch(...a),
  ) {}

  private cabecalhos(): Record<string, string> {
    return { Authorization: `Bearer ${this.config.chave}`, apikey: this.config.chave, 'Content-Type': 'application/json' };
  }

  async apagar(caminhos: readonly string[]): Promise<void> {
    if (caminhos.length === 0) return;
    const r = await this.buscar(`${this.config.url}/storage/v1/object/${BUCKET_DE_DOCUMENTOS}`, {
      method: 'DELETE', headers: this.cabecalhos(), body: JSON.stringify({ prefixes: caminhos }),
    });
    if (!r.ok) throw new Error(`storage_${r.status}`);
  }

  async apagarPrefixo(prefixo: string): Promise<void> {
    const r = await this.buscar(`${this.config.url}/storage/v1/object/list/${BUCKET_DE_DOCUMENTOS}`, {
      method: 'POST', headers: this.cabecalhos(), body: JSON.stringify({ prefix: prefixo, limit: 1000 }),
    });
    if (!r.ok) throw new Error(`storage_${r.status}`);
    const objetos = (await r.json()) as { name: string }[];
    await this.apagar(objetos.map((o) => `${prefixo.replace(/\/$/, '')}/${o.name}`));
  }
}
