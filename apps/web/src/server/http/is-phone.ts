const PHONE_AGENT = /iPhone|Android[^)]*Mobile/;

/** A phone never gets the computer layout, so the server can skip what only that one shows. When unsure, it is not a phone. */
export function isPhone(headers: Pick<Headers, 'get'>): boolean {
  const hint = headers.get('sec-ch-ua-mobile');
  return hint === null ? PHONE_AGENT.test(headers.get('user-agent') ?? '') : hint === '?1';
}
