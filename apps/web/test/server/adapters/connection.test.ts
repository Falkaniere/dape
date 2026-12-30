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
  it.each(['verify-ca', 'verify-full'])('checks the certificate when the URL asks for it (%s)', (mode) => {
    expect(sslFor(`${REMOTE}?sslmode=${mode}`)).toBe('verify-full');
  });
  it('the last sslmode is the one that counts, and a plain one never wins', () => {
    expect(sslFor(`${REMOTE}?sslmode=verify-full&sslmode=disable`)).toBe('require');
  });
  it('accepts a password with characters that a strict URL refuses, without an error that carries it', () => {
    expect(sslFor('postgresql://user:p#ss@pooler.example.com:6543/postgres')).toBe('require');
    expect(sslFor('postgresql://user:p#s@s@localhost:5432/dape_test')).toBe(false);
  });
  it('a password that looks like a local host does not turn the encryption off', () => {
    expect(sslFor('postgresql://user:@localhost@pooler.example.com:6543/postgres')).toBe('require');
  });
  it('requires encryption when one of several hosts is remote', () => {
    expect(sslFor('postgresql://user:pass@localhost,pooler.example.com/postgres')).toBe('require');
  });
  it.each(['localhost', '127.0.0.1', '[::1]'])('leaves the database of the machine itself (%s) without encryption', (host) => {
    expect(sslFor(`postgresql://user:pass@${host}:5432/dape_test`)).toBe(false);
  });
  it('requires encryption when the URL points to another host in its parameters', () => {
    expect(sslFor('postgresql://user:pass@localhost:5432/postgres?host=pooler.example.com')).toBe('require');
  });
});
