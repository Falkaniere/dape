/** Textos fixos de falha. Nenhum tem dígito: números só chegam ao usuário vindos do código. */
export const TEMPLATES = {
  numero_sem_fonte:
    'Não consegui confirmar esse número, então prefiro não mostrar. Posso pedir o cálculo ao app: abra o Mapa ou me peça para consultar o mapa.',
  ia_indisponivel:
    'Não consegui responder agora. Você pode registrar pelo formulário, que já está preenchido com o que entendi, e tentar a conversa de novo daqui a pouco.',
  recusa: 'Não posso ajudar com esse pedido. Se foi um engano, reformule ou use o formulário.',
  sem_consentimento: 'Para usar a conversa com IA, aceite antes o termo de uso na tela da Conversa.',
  limite_do_mes: 'Você chegou ao limite de uso da IA neste mês. O app continua funcionando normalmente pelos formulários.',
  tempo_esgotado: 'A resposta demorou demais. Tente de novo ou use o formulário.',
} as const;

export type ChaveDeTemplate = keyof typeof TEMPLATES;

export function templateParaNumeroSemFonte(): string {
  return TEMPLATES.numero_sem_fonte;
}
