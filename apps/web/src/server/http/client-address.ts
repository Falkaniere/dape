/** Who is calling, for rate limits only. Vercel overwrites `x-real-ip`, so the caller cannot choose it there. */
export function clientAddress(headers: Pick<Headers, 'get'>): string {
  return headers.get('x-real-ip') ?? 'unknown';
}
