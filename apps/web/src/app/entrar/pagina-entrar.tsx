'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { criarAutenticadorSupabase } from '@/cliente/autenticador-supabase';
import { FormularioEntrar } from '@/componentes/entrar/formulario-entrar';
import { TelaEntrar } from '@/componentes/entrar/tela-entrar';

export function PaginaEntrar() {
  const router = useRouter();
  const autenticador = useMemo(() => criarAutenticadorSupabase(), []);
  return (
    <TelaEntrar>
      <FormularioEntrar autenticador={autenticador} onSucesso={() => router.replace('/mapa')} />
    </TelaEntrar>
  );
}
