import { NextResponse } from 'next/server';
import { webhookDependencies } from '@/server/privileged/billing-composition';
import { handleWebhook } from '@/server/use-cases/billing/webhook-handler';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const dep = webhookDependencies();
  if (!dep) return new NextResponse(null, { status: 404 });
  const r = await handleWebhook(dep, { rawBody: await request.text(), signature: request.headers.get('stripe-signature') });
  return NextResponse.json(r.body, { status: r.status });
}
