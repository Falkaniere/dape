import { SignJWT } from 'jose';
import postgres from 'postgres';
import type { BrowserContext } from '@playwright/test';

export const banco = () => postgres(process.env['E2E_DATABASE_URL'] as string, { max: 1, prepare: false });

/** Cria o usuário no Auth local, assina um JWT HS256 válido (o servidor usa o mesmo segredo) e põe o cookie de sessão. */
export async function entrarComoNovoUsuario(context: BrowserContext, userId: string): Promise<void> {
  const sql = banco();
  await sql`insert into auth.users (id, email) values (${userId}, ${`${userId}@teste.dev`}) on conflict do nothing`;
  await sql.end();
  const issuer = `${process.env['E2E_SUPABASE_URL']}/auth/v1`;
  const token = await new SignJWT({ role: 'authenticated', email: `${userId}@teste.dev` })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer(issuer).setAudience('authenticated').setSubject(userId).setExpirationTime('2h')
    .sign(new TextEncoder().encode(process.env['E2E_JWT_SECRET'] as string));
  await context.addCookies([{ name: 'sb-teste-auth-token', value: JSON.stringify({ access_token: token }), url: 'http://localhost:3100' }]);
}
