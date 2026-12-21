import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';

export function DataExport() {
  return (
    <section aria-labelledby="title-data" className={CARD}>
      <h2 id="title-data" className={TITLE_SECAO}>Seus dados</h2>
      <p className="m-0 leading-[1.4]">Baixe tudo o que o dápé guarda sobre você.</p>
      <div className="flex flex-wrap gap-2">
        <a className={BUTTON_CONTORNO} href="/api/profile/export?format=json" download>Baixar tudo (JSON)</a>
        <a className={BUTTON_CONTORNO} href="/api/profile/export?format=csv" download>Baixar lançamentos (CSV)</a>
      </div>
    </section>
  );
}
