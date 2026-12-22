/** Fixed failure texts. None has a digit: numbers only reach the user coming from code. */
export const TEMPLATES = {
  number_without_source:
    'Não consegui confirmar esse número, então prefiro não mostrar. Posso pedir o cálculo ao app: abra o Mapa ou me peça para consultar o mapa.',
  ai_unavailable:
    'Não consegui responder agora. Você pode registrar pelo formulário, que já está preenchido com o que entendi, e tentar a conversa de novo daqui a pouco.',
  refusal: 'Não posso ajudar com esse pedido. Se foi um engano, reformule ou use o formulário.',
  no_consent: 'Para usar a conversa com IA, aceite antes o termo de uso na tela da Conversa.',
  monthly_limit: 'Você chegou ao limite de uso da IA neste mês. O app continua funcionando normalmente pelos formulários.',
  trial_ended:
    'Seu teste grátis acabou. Seu Mapa e seus dados continuam aqui. Para voltar a conversar e enviar documentos, escolha um plano.',
  subscription_inactive:
    'Sua assinatura não está ativa. Seu Mapa e seus dados continuam aqui. Para voltar a conversar e enviar documentos, atualize seu plano.',
  already_read: 'Este arquivo já foi lido ou ainda está sendo lido.',
  timeout: 'A resposta demorou demais. Tente de novo ou use o formulário.',
} as const;

export type KeyTemplate = keyof typeof TEMPLATES;

export function templateForNumberWithoutSource(): string {
  return TEMPLATES.number_without_source;
}
