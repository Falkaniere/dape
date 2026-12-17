import { timingSafeEqual } from 'node:crypto';

/** `Authorization: Bearer <CRON_SECRET>` (formato do Vercel Cron), comparado em tempo constante. Sem segredo configurado, nega. */
export function cronAutorizado(authorization: string | null, segredo: string | undefined): boolean {
  if (!segredo || segredo.length < 16 || !authorization) return false;
  const esperado = Buffer.from(`Bearer ${segredo}`);
  const recebido = Buffer.from(authorization);
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}
