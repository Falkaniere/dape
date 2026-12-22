import { NextResponse } from 'next/server';
import { runDailyPurge } from '@/server/use-cases/documents/purge-files';
import { cronAuthorized } from '@/server/http/cron-secret';
import { reconcileSubscriptions } from '@/server/use-cases/billing/sync-subscription';
import { syncDependencies } from '@/server/privileged/billing-composition';
import { purgeDependencies } from '@/server/privileged/composition';

export const runtime = 'nodejs';

async function handle(request: Request): Promise<NextResponse> {
  if (!cronAuthorized(request.headers.get('authorization'), process.env['CRON_SECRET'])) {
    return NextResponse.json({ error: { field: 'authorization', message: 'Não autorizado.' } }, { status: 401 });
  }
  const r = await runDailyPurge(purgeDependencies(), new Date());
  const billing = syncDependencies();
  const subscriptions = billing ? await reconcileSubscriptions(billing) : null;
  return NextResponse.json({ ...r, ...(subscriptions ? { subscriptions } : {}) }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export const GET = handle;
export const POST = handle;
