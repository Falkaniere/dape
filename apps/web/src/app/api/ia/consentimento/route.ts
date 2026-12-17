import { NextResponse } from 'next/server';
import { dependenciasDoConsentimento } from '@/server/composicao';
import { tratarConsentimento } from '@/server/casos-de-uso/ia/tratar-consentimento';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';

async function tratar(request: Request, metodo: 'POST' | 'DELETE'): Promise<NextResponse> {
  const corpo: unknown = metodo === 'POST' ? await request.json().catch(() => null) : null;
  const r = await tratarConsentimento(dependenciasDoConsentimento(), { metodo, corpo, credenciais: credenciaisDe(request) });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}

export const POST = (request: Request) => tratar(request, 'POST');
export const DELETE = (request: Request) => tratar(request, 'DELETE');
