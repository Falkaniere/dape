import { vi } from 'vitest';

/** Fake `fetch`: answers in order and repeats the last answer. */
export function fakeSend(...answers: { status: number; body: unknown }[]) {
  const list = answers.length > 0 ? answers : [{ status: 201, body: { id: 'new' } }];
  let n = 0;
  const send = vi.fn(async () => {
    const a = list[Math.min(n++, list.length - 1)]!;
    return new Response(JSON.stringify(a.body), { status: a.status });
  });
  const calls = () => (send.mock.calls as unknown as [string, RequestInit][]).map(([url, init]) => ({ url, body: JSON.parse(init.body as string) as Record<string, unknown> }));
  return { send: send as unknown as typeof fetch, calls };
}
