/** Confere o código de e-mail (OTP) do próprio usuário: reconfirmação antes de uma ação irreversível. */
export interface VerificadorDeCodigo {
  verificar(email: string, codigo: string): Promise<boolean>;
}

/** Remove o usuário do Auth (o cascade apaga os dados). Implementação só em `server/privilegiado/`. */
export interface ExclusaoDeUsuario {
  excluir(userId: string): Promise<void>;
}
