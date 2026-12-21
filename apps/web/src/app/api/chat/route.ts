import { chatDependencies } from '@/server/composition-chat';
import { chatValidateInput } from '@/server/use-cases/ai/handle-chat';
import { chat } from '@/server/ai/orchestrator';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';
export const maxDuration = 60;

const WITHOUT_CACHE = { 'Cache-Control': 'private, no-store' };

/**
 * NDJSON response: the `processing` line goes out right away (the screen shows "thinking") and the last line carries the result.
 * An invalid session or body leaves early, as normal JSON with the HTTP status.
 */
export async function POST(request: Request): Promise<Response> {
  const dep = chatDependencies();
  const body: unknown = await request.json().catch(() => null);
  const input = await chatValidateInput(dep, { body, credentials: credentialsOf(request) });
  if (!input.ok) return Response.json(input.response.body, { status: input.response.status, headers: WITHOUT_CACHE });

  const encoder = new TextEncoder();
  const line = (value: unknown): Uint8Array => encoder.encode(`${JSON.stringify(value)}\n`);
  const flow = new ReadableStream<Uint8Array>({
    async start(control) {
      control.enqueue(line({ type: 'processing' }));
      control.enqueue(line(await chat(dep.chat, input.claims, input.text)));
      control.close();
    },
  });
  return new Response(flow, { status: 200, headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...WITHOUT_CACHE } });
}
