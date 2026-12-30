import { afterEach, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';

const open: DbConnection[] = [];
/** The options postgres.js ends up with; it only connects on the first query. */
function sslFor(url: string): unknown {
  const connection = createConnection(url);
  open.push(connection);
  return connection.options.ssl;
}
afterEach(async () => { await Promise.all(open.splice(0).map((c) => c.end())); });

const REMOTE = 'postgresql://user:pass@pooler.example.com:6543/postgres';

describe('createConnection', () => {
  it('requires encryption with a remote database, even when the URL says nothing', () => {
    expect(sslFor(REMOTE)).toBe('require');
  });
  it.each(['disable', 'allow', 'prefer', 'require'])('does not let sslmode=%s allow a plain connection', (mode) => {
    expect(sslFor(`${REMOTE}?sslmode=${mode}`)).toBe('require');
  });
  it('keeps the stricter mode of the URL, which also checks the certificate', () => {
    expect(sslFor(`${REMOTE}?sslmode=verify-full`)).toBe('verify-full');
  });
  it.each(['localhost', '127.0.0.1', '[::1]'])('leaves the database of the machine itself (%s) without encryption', (host) => {
    expect(sslFor(`postgresql://user:pass@${host}:5432/dape_test`)).toBe(false);
  });
  it('requires encryption when the URL points to another host in its parameters', () => {
    expect(sslFor('postgresql://user:pass@localhost:5432/postgres?host=pooler.example.com')).toBe('require');
  });
});
