import { FormError } from '../first-run/form-field';
import { BUTTON_CONTORNO } from '../styles';
import { usePost } from '../use-post';

/** For a partly paid statement: nothing else is owed in it, without recording another payment. */
export function SettleStatement({ id, onSettled, send }: { id: string; onSettled: () => void; send: typeof fetch }) {
  const { sending, error, post } = usePost(send, onSettled);
  return (
    <section aria-labelledby="settle-title" className="flex flex-col gap-3 border-t border-line-light pt-4">
      <h3 id="settle-title" className="m-0 text-[17px] font-bold">Não vai pagar esse resto aqui?</h3>
      <p className="m-0 text-[15px] leading-[1.4] text-muted">Se o banco cobrou menos, ou se você já lançou esse resto em outra fatura, feche esta sem anotar outro pagamento. Assim o valor não conta duas vezes.</p>
      <button type="button" className={`${BUTTON_CONTORNO} min-h-12`} disabled={sending} onClick={() => void post('/api/bills/settled-statements', { id, settled: true })}>Não falta mais nada nesta fatura</button>
      <FormError message={error} />
    </section>
  );
}
