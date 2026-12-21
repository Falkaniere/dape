'use client';

import { useRouter } from 'next/navigation';
import { FormularioCadastro } from './formulario-cadastro';
import { FormularioLancamento } from './formulario-lancamento';
import type { OpcaoDeMeio } from './formulario-lancamento';

export function FormulariosDaTela({ meios }: { meios: OpcaoDeMeio[] }) {
  const router = useRouter();
  const atualizar = () => router.refresh();
  const contas = meios.filter((m) => m.tipo === 'conta');
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl bg-white p-4">
        <FormularioLancamento meios={meios} aoMudar={atualizar} />
      </div>
      <details className="group rounded-2xl bg-ceu-2 px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-bold">Cadastrar conta, cartão ou conta a pagar</summary>
        <div className="flex flex-col gap-4 pb-4">
          <FormularioCadastro tipo="contas" aoMudar={atualizar} />
          <FormularioCadastro tipo="cartoes" contas={contas} aoMudar={atualizar} />
          <FormularioCadastro tipo="compromissos" aoMudar={atualizar} />
        </div>
      </details>
    </div>
  );
}
