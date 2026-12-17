'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { criarAutenticadorSupabase } from '@/cliente/autenticador-supabase';
import { FormularioEntrar } from '@/componentes/entrar/formulario-entrar';

export function PaginaEntrar() {
  const router = useRouter();
  const autenticador = useMemo(() => criarAutenticadorSupabase(), []);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <h1>Entrar</h1>
      <FormularioEntrar autenticador={autenticador} onSucesso={() => router.replace('/mapa')} />
    </main>
  );
}
