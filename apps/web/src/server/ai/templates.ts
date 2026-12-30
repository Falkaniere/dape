/** Fixed failure texts. None has a digit: numbers only reach the user coming from code. */
export const TEMPLATES = {
  number_without_source:
    'Não consegui confirmar esse número, então prefiro não mostrar. Posso pedir o cálculo ao app: abra a Projeção ou me peça para consultar.',
  ai_unavailable:
    'Não consegui responder agora. Você pode registrar pelo formulário, que já está preenchido com o que entendi, e tentar a conversa de novo daqui a pouco.',
  check_card: 'Preparei o cartão. Confira se está certo antes de confirmar.',
  refusal: 'Não posso ajudar com esse pedido. Se foi um engano, reformule ou use o formulário.',
  off_topic: 'Aqui eu só ajudo com o seu dinheiro: gastos, contas, faturas, dívidas e a projeção do seu saldo. O que você quer ver?',
  too_long: 'A resposta ficou longa demais. Pergunte uma coisa de cada vez, como quanto ainda dá para gastar ou o que vence neste mês.',
  no_consent: 'Para usar a conversa com IA, aceite antes o termo de uso na tela da Conversa.',
  monthly_limit: 'Você chegou ao limite de uso da IA neste mês. O app continua funcionando normalmente pelos formulários.',
  timeout: 'A resposta demorou demais. Tente de novo ou use o formulário.',
} as const;

export type KeyTemplate = keyof typeof TEMPLATES;

export function templateForNumberWithoutSource(): string {
  return TEMPLATES.number_without_source;
}
