import { NextResponse } from 'next/server';
import { preferencesDependencies } from '@/server/composition';
import { mapSavePreferences } from '@/server/use-cases/map-save-preferences';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await mapSavePreferences(preferencesDependencies(), { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
