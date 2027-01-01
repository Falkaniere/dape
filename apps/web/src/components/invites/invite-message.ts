const SUBJECT = 'Seu acesso ao dápé foi liberado';

/** What the invited person reads. The account only opens with this same e-mail. */
export function inviteMessage(email: string): string {
  return `Oi! Seu acesso ao dápé foi liberado. Entre em https://dape.app/sign-in com o e-mail ${email}. Você recebe um código de 6 números e pronto, não precisa de senha.`;
}

export function inviteMailto(email: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(inviteMessage(email))}`;
}
