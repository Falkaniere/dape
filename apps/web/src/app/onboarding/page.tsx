import Link from 'next/link';

export default function Page() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <p className="font-titulo text-xl font-extrabold">dápé</p>
      <h1 className="font-titulo text-4xl font-extrabold text-[var(--cor-texto)]">Saia do buraco um mês de cada vez</h1>
      <p className="text-[var(--cor-texto-2)]">Conte o que entra, o que sai e o que você deve. O app desenha o caminho de volta.</p>
      <Link
        href="/sign-in"
        className="flex min-h-11 items-center justify-center rounded-full bg-[var(--cor-destaque)] px-6 font-bold text-[var(--cor-texto)]"
      >
        Montar meu mapa
      </Link>
    </main>
  );
}
