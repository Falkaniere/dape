import { NextResponse } from 'next/server';
import { editBillDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { handleEditBill } from '@/server/use-cases/bills/edit-bill';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleEditBill(editBillDependencies(), { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
