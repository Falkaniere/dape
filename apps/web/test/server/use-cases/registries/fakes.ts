import { dateCivil } from '@dape/core';
import type { Tx } from '@/server/ports/executor-transactional';
import type { InsertionRegistry, RepositoryRegistries } from '@/server/ports/repository-registries';
import type { RecordIdempotency, RepositoryOperation } from '@/server/ports/repository-operation';
import type { RegistryDependencies } from '@/server/use-cases/registries/dependencies';
import type { GateDependencies } from '@/server/use-cases/registries/handle-registry';

export const TX = {} as Tx;
export const User = '11111111-1111-4111-8111-111111111111';

export function repoFalse(existing: string[] = []) {
  const lines: InsertionRegistry[] = [];
  const archived: string[] = [];
  const repo: RepositoryRegistries = {
    insert: async (_tx, l) => void lines.push(l),
    archive: async (_tx, target, id) => (existing.includes(id) ? (archived.push(id), true) : false),
  };
  return { repo, lines, archived };
}

export function depFalse(existing: string[] = []) {
  const { repo, lines, archived } = repoFalse(existing);
  let n = 0;
  const dep: RegistryDependencies = {
    repo,
    clock: { today: () => dateCivil('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `id-${++n}`,
  };
  return { dep, lines, archived };
}

export function gateFalse(existing: string[] = []) {
  const base = depFalse(existing);
  const idempotencies = new Map<string, RecordIdempotency>();
  const events: [string, string, string | null][] = [];
  const operation: RepositoryOperation = {
    findIdempotency: async (_tx, key) => idempotencies.get(key) ?? null,
    recordIdempotency: async (_tx, key, route, status, resourceId) => void idempotencies.set(key, { status, resourceId }),
    recordEvent: async (_tx, action, entity, id) => void events.push([action, entity, id]),
  };
  const executorCalls: { sub: string; write: boolean | undefined }[] = [];
  const dep: GateDependencies = {
    ...base.dep,
    operation,
    verifier: { verify: async (t) => { if (t !== 'good') throw new Error('x'); return { sub: User, role: 'authenticated' as const }; } },
    executor: { withUserTransaction: async (claims, fn, options) => { executorCalls.push({ sub: claims.sub, write: options?.write }); return fn(TX); } },
  };
  return { dep, lines: base.lines, events, idempotencies, executorCalls };
}
