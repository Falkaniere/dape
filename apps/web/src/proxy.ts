import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { criarVerificadorDoAmbiente } from '@/server/adaptadores/sessao/verificador-jwks';
import { obterUsuarioDaRequisicao } from '@/server/casos-de-uso/obter-usuario-da-requisicao';
import type { VerificadorSessao } from '@/server/portas/verificador-sessao';
import { decidirAcesso } from '@/server/sessao/decidir-acesso';

/**
 * Next 16: `proxy.ts` substitui `middleware.ts` e roda no runtime Node.
 * Sem sessão válida, páginas vão para /entrar e a API responde 401. A autorização fina é sempre da RLS.
 */
export function criarProxy(obterVerificador: () => VerificadorSessao) {
  return async function proxy(request: NextRequest): Promise<NextResponse> {
    const caminho = request.nextUrl.pathname;
    const cookies = Object.fromEntries(request.cookies.getAll().map((c) => [c.name, c.value]));
    const claims = await obterUsuarioDaRequisicao(
      { authorization: request.headers.get('authorization'), cookies },
      obterVerificador(),
    );
    switch (decidirAcesso(caminho, claims !== null)) {
      case 'liberar':
        return NextResponse.next();
      case 'negar_401':
        return NextResponse.json({ erro: 'sessao_invalida' }, { status: 401 });
      case 'redirecionar_entrar':
        return NextResponse.redirect(new URL('/entrar', request.url));
    }
  };
}

let verificador: VerificadorSessao | undefined;
export const proxy = criarProxy(() => (verificador ??= criarVerificadorDoAmbiente()));

export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };
