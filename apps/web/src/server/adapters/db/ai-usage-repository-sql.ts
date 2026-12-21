import type { Tx } from '../../ports/db-transaction-executor';
import type { RecentUsageCounter } from '../../ports/rate-limit';
import type { UsageDetail, AiUsageRepository } from '../../ports/ai-usage-repository';
import { sqlOf } from './with-user-db-transaction';

export class AiUsageRepositorySql implements AiUsageRepository, RecentUsageCounter {
  async currentConsent(tx: Tx, version: string): Promise<boolean> {
    const lines = await sqlOf(tx)`select 1 from app.consents where terms_version = ${version} and revoked_at is null limit 1`;
    return lines.length > 0;
  }

  async acceptConsent(tx: Tx, version: string): Promise<void> {
    await sqlOf(tx)`select app.record_consent(${version})`;
  }

  async revokeConsent(tx: Tx): Promise<void> {
    await sqlOf(tx)`select app.revoke_consent()`;
  }

  async reserve(tx: Tx, month: string, costMax: number): Promise<boolean> {
    const [r] = await sqlOf(tx)<{ ok: boolean }[]>`select app.reserve_ai_cost(${month}::date, ${costMax}::bigint) as ok`;
    return r?.ok === true;
  }

  async usagesInLastMinute(tx: Tx): Promise<number> {
    const [r] = await sqlOf(tx)<{ n: string }[]>`select count(*)::text as n from app.ai_usage where created_at > now() - interval '1 minute'`;
    return Number(r?.n ?? 0);
  }

  async settle(tx: Tx, month: string, reserved: number, real: number, usage: UsageDetail): Promise<void> {
    const json = JSON.stringify({
      route: usage.route, model: usage.model, tokens_input: usage.tokensInput, tokens_output: usage.tokensOutput,
      tokens_cache_write: usage.tokensCacheWrite, tokens_cache_read: usage.tokensCacheRead,
    });
    await sqlOf(tx)`select app.settle_ai_cost(${month}::date, ${reserved}::bigint, ${real}::bigint, ${json}::text::jsonb)`;
  }
}
