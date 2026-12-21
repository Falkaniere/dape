import { civilDate } from '@dape/core';
import type { Tx } from '@/server/ports/db-transaction-executor';
import type { RegistryInsert, RegistryRepository } from '@/server/ports/registry-repository';
import type { IdempotencyRecord, OperationRepository } from '@/server/ports/operation-repository';
import type { RegistryDependencies } from '@/server/use-cases/registry/dependencies';
import type { HandlerDependencies } from '@/server/use-cases/registry/handle-registry';

export const TX = {} as Tx;
export const USER = '11111111-1111-4111-8111-111111111111';

export function repoFake(existing: string[] = []) {
  const lines: RegistryInsert[] = [];
  const archived: string[] = [];
  const archivedAt: { now: Date; today: string }[] = [];
  const repo: RegistryRepository = {
    insert: async (_tx, l) => void lines.push(l),
    archive: async (_tx, _target, id, when) => (existing.includes(id) ? (archived.push(id), archivedAt.push(when), true) : false),
  };
  return { repo, lines, archived, archivedAt };
}

export function depFake(existing: string[] = []) {
  const { repo, lines, archived, archivedAt } = repoFake(existing);
  let n = 0;
  const dep: RegistryDependencies = {
    repo,
    clock: { today: () => civilDate('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `id-${++n}`,
  };
  return { dep, lines, archived, archivedAt };
}

export function fakeHandler(existing: string[] = []) {
  const base = depFake(existing);
  const idempotency = new Map<string, IdempotencyRecord>();
  const events: [string, string, string | null][] = [];
  const operation: OperationRepository = {
    findIdempotency: async (_tx, key) => idempotency.get(key) ?? null,
    recordIdempotency: async (_tx, key, _route, status, resourceId) => void idempotency.set(key, { status, resourceId }),
    recordEvent: async (_tx, action, entity, id) => void events.push([action, entity, id]),
  };
  const callsExecutor: { sub: string; write: boolean | undefined }[] = [];
  const dep: HandlerDependencies = {
    ...base.dep,
    operation,
    verifier: { verify: async (t) => { if (t !== 'bom') throw new Error('x'); return { sub: USER, role: 'authenticated' as const }; } },
    executor: { withUserDbTransaction: async (claims, fn, options) => { callsExecutor.push({ sub: claims.sub, write: options?.write }); return fn(TX); } },
  };
  return { dep, lines: base.lines, events, idempotency, callsExecutor };
}
