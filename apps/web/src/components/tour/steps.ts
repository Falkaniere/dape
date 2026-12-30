import type { NowHighlight } from '@/server/use-cases/get-now';

/** What a step points at: the elements that carry it in `data-tour`. A tab exists in both navigations, and only one is showing. */
export type TourTarget = 'number' | 'record' | 'spending' | 'chat' | 'outlook' | 'accounts';

export interface TourStep {
  target: TourTarget;
  title: string;
  text: string;
}

/** Agora with the tour open. */
export const TOUR_HREF = '/now?tour=1';

export const isTouring = (search: string): boolean => new URLSearchParams(search).get('tour') === '1';

const INCOMPLETE = 'Ela mostra quanto ainda cabe gastar. Para isso, falta informar os dados que aparecem aqui.';
const NUMBER: Record<NowHighlight['type'], string> = {
  statement: 'Ela mostra quanto ainda cabe na fatura sem faltar dinheiro, ou quanto já passou.',
  month_end: 'Ela mostra como o mês termina, com o que ainda entra e o que ainda sai.',
  missing: INCOMPLETE,
  incomplete: INCOMPLETE,
};

/** The stops, in order. The first one promises only what the screen can answer. */
export function tourSteps(answer: NowHighlight['type']): TourStep[] {
  return [
    { target: 'number', title: 'Esta é a sua tela principal', text: NUMBER[answer] },
    { target: 'record', title: 'Gastou? Anote aqui', text: 'Diga o valor e como pagou. Os números do app mudam na hora.' },
    { target: 'spending', title: 'Gastos: para onde foi', text: 'Veja quanto foi em cada categoria e, se quiser, defina um teto para ela.' },
    { target: 'chat', title: 'Conversa: escreva do seu jeito', text: '“Gastei 40 no mercado” ou “dá para comprar uma TV?”. Você também pode enviar a fatura. Nada é salvo sem você confirmar.' },
    { target: 'outlook', title: 'Projeção: 12 meses à frente', text: 'Veja como seu saldo fica no fim de cada mês e em qual deles o dinheiro aperta.' },
    { target: 'accounts', title: 'Contas: o que falta pagar', text: 'Pagou uma conta? Marque aqui. O app nunca marca sozinho. Para rever este tour, abra Ajustes.' },
  ];
}
