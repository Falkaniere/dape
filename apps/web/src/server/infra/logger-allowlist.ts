import { createHmac } from 'node:crypto';
import type { EventLog, Logger } from '../ports/logger';

const Allowed = ['route', 'status', 'duration_ms', 'tokens', 'user_hash'] as const;
type Output = (line: string) => void;

function isPrimitive(value: unknown): value is string | number {
  return typeof value === 'string' || typeof value === 'number';
}

/**
 * Logger with an allowlist only. Any key outside it is discarded and only the NAME becomes `field_discarded`
 * (never the value). Non-primitive values in allowed fields are also discarded.
 */
export function createLogger(output: Output = (line) => process.stdout.write(`${line}\n`)): Logger {
  const emit = (level: 'info' | 'error', event: EventLog): void => {
    const gross = event as Record<string, unknown>;
    const clean: Record<string, unknown> = { level };
    const discarded: string[] = [];
    for (const [key, value] of Object.entries(gross)) {
      if ((Allowed as readonly string[]).includes(key) && isPrimitive(value)) clean[key] = value;
      else discarded.push(key);
    }
    if (discarded.length > 0) clean['field_discarded'] = discarded.sort();
    output(JSON.stringify(clean));
  };
  return { info: (e) => emit('info', e), error: (e) => emit('error', e) };
}

/** HMAC-SHA256 of the user_id with an environment secret, truncated to 16 characters: correlates without identifying. */
export function userHash(userId: string, secret: string): string {
  return createHmac('sha256', secret).update(userId).digest('hex').slice(0, 16);
}
