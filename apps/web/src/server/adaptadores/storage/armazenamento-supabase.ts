import type { ArmazenamentoDoUsuario } from '../../portas/armazenamento';

export const BUCKET_DE_DOCUMENTOS = 'documentos';

/** Storage do Supabase pela API REST, com o JWT do próprio usuário (a policy do bucket decide). Nunca usa service_role. */
export class ArmazenamentoSupabase implements ArmazenamentoDoUsuario {
  constructor(
    private readonly urlDoProjeto: string,
    private readonly chavePublica: string,
    private readonly buscar: typeof fetch = (...a) => fetch(...a),
  ) {}

  async enviar(token: string, caminho: string, bytes: Uint8Array, mime: string): Promise<void> {
    const resposta = await this.buscar(`${this.urlDoProjeto}/storage/v1/object/${BUCKET_DE_DOCUMENTOS}/${caminho}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: this.chavePublica, 'Content-Type': mime, 'x-upsert': 'false' },
      body: bytes as unknown as BodyInit,
    });
    if (!resposta.ok) throw new Error(`storage_${resposta.status}`);
  }

  async baixar(token: string, caminho: string): Promise<Uint8Array> {
    const resposta = await this.buscar(`${this.urlDoProjeto}/storage/v1/object/authenticated/${BUCKET_DE_DOCUMENTOS}/${caminho}`, {
      headers: { Authorization: `Bearer ${token}`, apikey: this.chavePublica },
    });
    if (!resposta.ok) throw new Error(`storage_${resposta.status}`);
    return new Uint8Array(await resposta.arrayBuffer());
  }
}
