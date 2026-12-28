import { getBills } from '@/server/use-cases/bills/get-bills';
import type { Bills } from '@/server/use-cases/bills/get-bills';
import { TODAY, briefSnapshot, reais } from '../../../../packages/core/test/reference/brief-snapshot';

export { TODAY, reais };

/** The approved screen (docs/redesign/screens/05-bills.png). */
export const billsView: Bills = getBills(briefSnapshot, TODAY);

export const reply = (status: number, body: unknown = {}): Response => new Response(JSON.stringify(body), { status });
