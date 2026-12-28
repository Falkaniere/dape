import { NextResponse } from 'next/server';
import { categoryCeilingDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { saveCategoryCeiling } from '@/server/use-cases/spending/save-category-ceiling';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await saveCategoryCeiling(categoryCeilingDependencies(), { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
