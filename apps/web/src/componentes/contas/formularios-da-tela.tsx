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
    <div className="flex flex-col gap-8">
      <FormularioLancamento meios={meios} aoMudar={atualizar} />
      <details>
        <summary className="min-h-11">Cadastrar conta, cartão ou conta a pagar</summary>
        <div className="flex flex-col gap-6 pt-4">
          <FormularioCadastro tipo="contas" aoMudar={atualizar} />
          <FormularioCadastro tipo="cartoes" contas={contas} aoMudar={atualizar} />
          <FormularioCadastro tipo="compromissos" aoMudar={atualizar} />
        </div>
      </details>
    </div>
  );
}
