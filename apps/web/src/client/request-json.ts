export const OFFLINE_MESSAGE = 'Sem conexão. Confira a internet e tente de novo.';

export interface ErrorBody {
  error?: { message: string; field?: string };
}

export interface JsonReply<T> {
  ok: boolean;
  /** 0 when the request never got an answer. */
  status: number;
  body: Partial<T> & ErrorBody;
}

/** `fetch` for the screens: a dropped connection or a non-JSON answer becomes a reply, so the caller always gets to unlock its button. */
export async function requestJson<T = unknown>(send: typeof fetch, url: string, init?: RequestInit): Promise<JsonReply<T>> {
  let response: Response;
  try {
    response = await send(url, init);
  } catch {
    return { ok: false, status: 0, body: { error: { message: OFFLINE_MESSAGE } } as JsonReply<T>['body'] };
  }
  const body = (await response.json().catch(() => ({}))) as JsonReply<T>['body'];
  return { ok: response.ok, status: response.status, body };
}
