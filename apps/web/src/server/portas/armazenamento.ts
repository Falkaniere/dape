/** Upload com a identidade do usuário (policy do bucket: só o próprio prefixo `{user_id}/`). */
export interface ArmazenamentoDoUsuario {
  enviar(token: string, caminho: string, bytes: Uint8Array, mime: string): Promise<void>;
  baixar(token: string, caminho: string): Promise<Uint8Array>;
}

/** Apagar arquivos sem identidade de usuário (expurgo e exclusão de conta). Implementação só em `server/privilegiado/`. */
export interface ArmazenamentoPrivilegiado {
  apagar(caminhos: readonly string[]): Promise<void>;
  apagarPrefixo(prefixo: string): Promise<void>;
}
