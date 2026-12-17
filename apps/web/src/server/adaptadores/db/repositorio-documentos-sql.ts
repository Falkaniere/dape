import type { Tx } from '../../portas/executor-transacional';
import type { DocumentoGuardado, NovoDocumento, RepositorioDocumentos } from '../../portas/repositorio-documentos';
import { sqlDe } from './com-transacao-do-usuario';

export class RepositorioDocumentosSql implements RepositorioDocumentos {
  async obter(tx: Tx, id: string): Promise<DocumentoGuardado | null> {
    const [d] = await sqlDe(tx)<DocumentoGuardado[]>`select id, caminho, mime, status from app.documentos where id = ${id} and apagado_em is null`;
    return d ?? null;
  }

  async marcarProcessado(tx: Tx, id: string): Promise<void> {
    await sqlDe(tx)`update app.documentos set status = 'processado' where id = ${id} and status = 'enviado'`;
  }

  async buscarPorHash(tx: Tx, sha256: string): Promise<{ id: string } | null> {
    const [d] = await sqlDe(tx)<{ id: string }[]>`select id from app.documentos where sha256 = ${sha256} limit 1`;
    return d ?? null;
  }

  async inserir(tx: Tx, d: NovoDocumento): Promise<boolean> {
    const linhas = await sqlDe(tx)`
      insert into app.documentos (id, caminho, mime, bytes, sha256, apagar_em)
      values (${d.id}, ${d.caminho}, ${d.mime}, ${d.bytes}, ${d.sha256}, ${d.apagarEm.toISOString()}::timestamptz)
      on conflict (user_id, sha256) do nothing returning id`;
    return linhas.length > 0;
  }
}
