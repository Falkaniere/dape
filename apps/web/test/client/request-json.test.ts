import { describe, expect, it } from 'vitest';
import { OFFLINE_MESSAGE, requestJson } from '@/client/request-json';

describe('requestJson', () => {
  it('returns the status and the parsed body', async () => {
    const send = async () => new Response('{"id":"x"}', { status: 201 });
    expect(await requestJson(send as never, '/api/x')).toEqual({ ok: true, status: 201, body: { id: 'x' } });
  });
  it('a dropped connection becomes a reply with a readable message, never an exception', async () => {
    const send = async () => { throw new TypeError('Failed to fetch'); };
    expect(await requestJson(send as never, '/api/x')).toEqual({ ok: false, status: 0, body: { error: { message: OFFLINE_MESSAGE } } });
  });
  it('a body that is not JSON (a crashed server) becomes an empty body', async () => {
    const send = async () => new Response('<html>', { status: 500 });
    expect(await requestJson(send as never, '/api/x')).toEqual({ ok: false, status: 500, body: {} });
  });
});
