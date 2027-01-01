import { DocumentsRepositorySql } from './adapters/db/documents-repository-sql';
import { BatchesRepositorySql } from './adapters/db/batches-repository-sql';
import { ConversationsRepositorySql } from './adapters/db/conversations-repository-sql';
import { DiscrepanciesRepositoryDrizzle } from './adapters/db/discrepancies-repository-drizzle';
import { SupabaseStorage } from './adapters/storage/supabase-storage';
import type { DocumentsHandlerDependencies } from './use-cases/documents/documents-handler';
import type { HandlerDependenciesUpload } from './use-cases/documents/handle-upload';
import type { AnnounceHabitsDependencies } from './use-cases/spending/announce-habits';
import { chatDependencies } from './chat-composition';
import { handlerDependencies, proposalsHandlerDependencies } from './composition';

function storage(): SupabaseStorage {
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const publicKey = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !publicKey) throw new Error('Public Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL and public key).');
  return new SupabaseStorage(url, publicKey);
}

let upload: HandlerDependenciesUpload | undefined;

export function dependenciesUpload(): HandlerDependenciesUpload {
  if (upload) return upload;
  const base = handlerDependencies();
  upload = {
    verifier: base.verifier,
    upload: { executor: base.executor, documents: new DocumentsRepositorySql(), storage: storage(), batches: new BatchesRepositorySql(), clock: base.clock, ids: base.ids },
  };
  return upload;
}

/** Reading a batch needs only the database: the page does not depend on Storage or the AI being configured. */
export function batchReadDependencies() {
  return { executor: handlerDependencies().executor, batches: new BatchesRepositorySql(), snapshot: proposalsHandlerDependencies().snapshot };
}

let handler: DocumentsHandlerDependencies | undefined;

/** Process a document (AI) and decide a batch (confirm/discard). Uses the same AI client and the same usage control as chat. */
export function documentsDependencies(): DocumentsHandlerDependencies {
  if (handler) return handler;
  const base = handlerDependencies();
  const proposals = proposalsHandlerDependencies();
  const { chat } = chatDependencies();
  const batches = new BatchesRepositorySql();
  handler = {
    verifier: base.verifier,
    processing: {
      executor: base.executor, documents: new DocumentsRepositorySql(), batches, storage: storage(), ai: chat.ai, usage: chat.usage,
      proposals: { repo: proposals.proposals, snapshot: proposals.snapshot, clock: base.clock, ids: base.ids }, ids: base.ids,
    },
    reopening: { executor: base.executor, batches, snapshot: proposals.snapshot },
    statement: {
      executor: base.executor, batches, snapshot: proposals.snapshot, confirmation: proposals,
      proposals: { repo: proposals.proposals, snapshot: proposals.snapshot, clock: base.clock, ids: base.ids },
    },
    decision: { executor: base.executor, batches, discrepancies: new DiscrepanciesRepositoryDrizzle(), confirmation: proposals, clock: base.clock },
  };
  return handler;
}

/** The message about the statements just read: only the database, no AI. */
export function habitsDependencies(): AnnounceHabitsDependencies {
  const { executor, verifier, clock, ids } = handlerDependencies();
  return { executor, verifier, clock, ids, batches: new BatchesRepositorySql(), conversations: new ConversationsRepositorySql(), snapshot: proposalsHandlerDependencies().snapshot };
}
