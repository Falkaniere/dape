import type { RegistryMatchView } from '@/server/use-cases/proposals/registry-question';
import { Button } from './button';
import { dayAndMonth } from './day-wording';
import { shortBrl } from './money';
import { BUTTON_CONTORNO } from './styles';

/** As the API receives it. */
export type RegistryReply = 'apart' | { id: string; reference_month: string };

interface Props {
  matches: readonly RegistryMatchView[];
  onAnswer: (reply: RegistryReply) => void;
  busy?: boolean;
}

const WORDS = {
  bill: { isIt: 'É esse pagamento?', yes: 'Sim, é esse', other: 'é outro gasto', none: 'Nenhum' },
  income: { isIt: 'É ela?', yes: 'Sim, é ela', other: 'é outra entrada', none: 'Nenhuma' },
} as const;

const nameOf = ({ kind, name }: RegistryMatchView): string => name ?? (kind === 'income' ? 'Renda' : 'Conta');

function Registered({ match }: { match: RegistryMatchView }) {
  const { kind, name, amount, due_at: dueAt } = match;
  const before = kind === 'bill' ? '' : name === null ? 'uma renda' : 'a renda ';
  return <>Você já cadastrou {before}{(kind === 'bill' || name !== null) && <strong>{nameOf(match)}</strong>}, de {shortBrl(amount)}, para {dayAndMonth(dueAt)}.</>;
}

/** Recording apart something already registered counts the money twice. Only the user knows if it is the same. */
export function RegistryQuestion({ matches, onAnswer, busy = false }: Props) {
  const [first] = matches;
  if (first === undefined) return null;
  const words = WORDS[first.kind];
  const reply = (m: RegistryMatchView) => () => onAnswer({ id: m.id, reference_month: m.reference_month });
  const single = matches.length === 1;
  return (
    <div role="alert" className="flex flex-col gap-2.5 rounded-xl bg-sky px-4 py-3">
      <p className="m-0 leading-[1.4]">{single ? <><Registered match={first} /> {words.isIt}</> : 'Você já cadastrou algo parecido. Qual destes é?'}</p>
      <p className="m-0 text-[15px] leading-[1.4]">Se for, o app conta uma vez só.</p>
      {matches.map((m) => (
        <Button key={m.id} className="min-h-12" disabled={busy} onClick={reply(m)}>{single ? words.yes : `${nameOf(m)}, de ${dayAndMonth(m.due_at)}`}</Button>
      ))}
      <button type="button" className={`${BUTTON_CONTORNO} min-h-12 disabled:opacity-50`} disabled={busy} onClick={() => onAnswer('apart')}>{single ? 'Não' : words.none}, {words.other}</button>
    </div>
  );
}
