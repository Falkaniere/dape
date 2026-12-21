import { createHmac } from 'node:crypto';
import type { EventLog, Logger } from '../ports/logger';

const ALLOWED = ['route', 'status', 'duration_ms', 'tokens', 'user_hash'] as const;
type Output = (line: string) => void;

function isPrimitive(amount: unknown): amount is string | number {
  return typeof amount === 'string' || typeof amount === 'number';
}

/**
 * Allowlist-only logger. Any key outside it is dropped and only its NAME becomes `discarded_field`
 * (never the value). Non-primitive values in the allowed fields are also dropped.
 */
export function createLogger(output: Output = (line) => process.stdout.write(`${line}\n`)): Logger {
  const emit = (level: 'info' | 'error', event: EventLog): void => {
    const raw = event as Record<string, unknown>;
    const clean: Record<string, unknown> = { level };
    const discarded: string[] = [];
    for (const [key, amount] of Object.entries(raw)) {
      if ((ALLOWED as readonly string[]).includes(key) && isPrimitive(amount)) clean[key] = amount;
      else discarded.push(key);
    }
    if (discarded.length > 0) clean['discarded_field'] = discarded.sort();
    output(JSON.stringify(clean));
  };
  return { info: (e) => emit('info', e), error: (e) => emit('error', e) };
}

/** HMAC-SHA256 of the user_id with an environment secret, truncated to 16 characters: correlates without identifying. */
export function hashUser(userId: string, secret: string): string {
  return createHmac('sha256', secret).update(userId).digest('hex').slice(0, 16);
}
