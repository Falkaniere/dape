/** Transação opaca: só o adaptador sabe o que há dentro. Os casos de uso nunca a abrem. */
export interface Tx {
  readonly __tx: unique symbol;
}

/** Claims do usuário JÁ VERIFICADO (o `user_id` nunca vem do corpo da requisição nem da IA). */
export interface ClaimsUsuario {
  sub: string;
  email?: string;
  role: 'authenticated';
}

export interface OpcoesTransacao {
  /** Escrita: começa travando a linha do usuário (serializa as escritas do mesmo usuário). */
  escrita?: boolean;
}

export interface ExecutorTransacional {
  /**
   * begin → set local role authenticated → set_config('request.jwt.claims', …, true)
   * → [app.travar_usuario() se escrita] → fn(tx) → commit. A RLS vale dentro da transação.
   */
  comTransacaoDoUsuario<T>(claims: ClaimsUsuario, fn: (tx: Tx) => Promise<T>, opcoes?: OpcoesTransacao): Promise<T>;
}
