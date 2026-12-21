import type { Tx } from './executor-transactional';

export interface UsageDetail {
  route: string;
  model: string;
  tokensInput: number;
  tokensOutput: number;
  tokensCacheWrite: number;
  tokensCacheReading: number;
}

/** Consent and monthly AI limit. Everything through the database's `security definer` functions (the user only reads). */
export interface RepositoryUsageAi {
  consentCurrent(tx: Tx, termsVersion: string): Promise<boolean>;
  acceptConsent(tx: Tx, termsVersion: string): Promise<void>;
  revokeConsent(tx: Tx): Promise<void>;
  /** Atomic reservation of the maximum cost against the monthly limit. `false` = limit exceeded. */
  reserve(tx: Tx, month: string, costMaxMicrousd: number): Promise<boolean>;
  fix(tx: Tx, month: string, reservedMicrousd: number, realMicrousd: number, usage: UsageDetail): Promise<void>;
}
