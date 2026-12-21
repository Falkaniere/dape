import type { Tx } from '../../ports/executor-transactional';
import type { UsageRecentCounter } from '../../ports/rate-limit';
import type { UsageDetail, RepositoryUsageAi } from '../../ports/repository-usage-ai';
import { sqlOf } from './with-user-transaction';

export class RepositoryUsageAiSql implements RepositoryUsageAi, UsageRecentCounter {
  async consentCurrent(tx: Tx, version: string): Promise<boolean> {
    const lines = await sqlOf(tx)`select 1 from app.consents where version_terms = ${version} and revoked_at is null limit 1`;
    return lines.length > 0;
  }

  async acceptConsent(tx: Tx, version: string): Promise<void> {
    await sqlOf(tx)`select app.record_consent(${version})`;
  }

  async revokeConsent(tx: Tx): Promise<void> {
    await sqlOf(tx)`select app.revoke_consent()`;
  }

  async reserve(tx: Tx, month: string, costMax: number): Promise<boolean> {
    const [r] = await sqlOf(tx)<{ ok: boolean }[]>`select app.reserve_cost_ai(${month}::date, ${costMax}::bigint) as ok`;
    return r?.ok === true;
  }

  async usesInLastMinute(tx: Tx): Promise<number> {
    const [r] = await sqlOf(tx)<{ n: string }[]>`select count(*)::text as n from app.usage_ai where created_at > now() - interval '1 minute'`;
    return Number(r?.n ?? 0);
  }

  async fix(tx: Tx, month: string, reserved: number, real: number, usage: UsageDetail): Promise<void> {
    const json = JSON.stringify({
      route: usage.route, model: usage.model, tokens_input: usage.tokensInput, tokens_output: usage.tokensOutput,
      tokens_cache_write: usage.tokensCacheWrite, tokens_cache_reading: usage.tokensCacheReading,
    });
    await sqlOf(tx)`select app.fix_cost_ai(${month}::date, ${reserved}::bigint, ${real}::bigint, ${json}::text::jsonb)`;
  }
}
