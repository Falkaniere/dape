/** Only these fields may be logged. No financial data. */
export type EventLog = { route: string; status: number; duration_ms: number; tokens?: number; user_hash?: string };

export interface Logger {
  info(e: EventLog): void;
  error(e: EventLog): void;
}
