import { ListaContasAPagar } from '@/componentes/contas/lista-contas-a-pagar';
import { ListaParcelas } from '@/componentes/contas/lista-parcelas';
import { FormulariosDaTela } from '@/componentes/contas/formularios-da-tela';
import { obterContasAPagar } from '@/server/casos-de-uso/obter-contas-a-pagar';
import { carregarDadosDoUsuario } from '@/server/sessao/dados-do-usuario';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, hoje } = await carregarDadosDoUsuario();
  const dados = obterContasAPagar(snapshot, hoje);
  const meios = [
    ...snapshot.contas.map((c) => ({ id: c.id, nome: c.nome, tipo: 'conta' as const })),
    ...snapshot.cartoes.map((c) => ({ id: c.id, nome: c.nome, tipo: 'cartao' as const })),
  ];
  return (
    <main className="flex-1 bg-nevoa pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 pt-14 pb-8 lg:pt-8">
      <h1 className="sr-only">Contas</h1>
      <ListaContasAPagar periodos={dados.periodos} />
      <ListaParcelas parcelas={dados.parcelas} />
      <FormulariosDaTela meios={meios} />
      </div>
    </main>
  );
}
