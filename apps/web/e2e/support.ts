import { SignJWT } from 'jose';
import postgres from 'postgres';
import type { BrowserContext } from '@playwright/test';

export const bank = () => postgres(process.env['E2E_DATABASE_URL'] as string, { max: 1, prepare: false });

/** Creates the user in the local Auth, signs a valid HS256 JWT (the server uses the same secret) and sets the session cookie. */
export async function loginHowNewUser(context: BrowserContext, userId: string): Promise<void> {
  const sql = bank();
  await sql`insert into auth.users (id, email) values (${userId}, ${`${userId}@test.dev`}) on conflict do nothing`;
  await sql.end();
  const issuer = `${process.env['E2E_SUPABASE_URL']}/auth/v1`;
  const token = await new SignJWT({ role: 'authenticated', email: `${userId}@test.dev` })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer(issuer).setAudience('authenticated').setSubject(userId).setExpirationTime('2h')
    .sign(new TextEncoder().encode(process.env['E2E_JWT_SECRET'] as string));
  await context.addCookies([{ name: 'sb-test-auth-token', value: JSON.stringify({ access_token: token }), url: 'http://localhost:3100' }]);
}
