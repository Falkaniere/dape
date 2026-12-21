import { NextResponse } from 'next/server';
import { mapDependencies } from '@/server/composition';
import { handleMap } from '@/server/use-cases/map-handler';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const r = await handleMap(mapDependencies(), {
    query: new URL(request.url).searchParams, credentials: credentialsOf(request), ifNoneMatch: request.headers.get('if-none-match'),
  });
  const headers: Record<string, string> = { 'Cache-Control': 'private, no-store' };
  if (r.etag) headers['ETag'] = r.etag;
  if (r.status === 304) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(r.body, { status: r.status, headers });
}
