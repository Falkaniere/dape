import { RepositoryDocumentsSql } from './adapters/db/repository-documents-sql';
import { RepositoryBatchesSql } from './adapters/db/repository-batches-sql';
import { StorageSupabase } from './adapters/storage/storage-supabase';
import type { DocumentsGateDependencies } from './use-cases/documents/gate-documents';
import type { UploadGateDependencies } from './use-cases/documents/handle-upload';
import { chatDependencies } from './composition-chat';
import { gateDependencies, proposalsGateDependencies } from './composition';

function storage(): StorageSupabase {
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const keyPublic = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !keyPublic) throw new Error('Public Supabase not configured (NEXT_PUBLIC_SUPABASE_URL and public key).');
  return new StorageSupabase(url, keyPublic);
}

let upload: UploadGateDependencies | undefined;

export function uploadDependencies(): UploadGateDependencies {
  if (upload) return upload;
  const base = gateDependencies();
  upload = {
    verifier: base.verifier,
    upload: { executor: base.executor, documents: new RepositoryDocumentsSql(), storage: storage(), clock: base.clock, ids: base.ids },
  };
  return upload;
}

let gate: DocumentsGateDependencies | undefined;

/** Process document (AI) and decide batch (confirm/discard). Uses the same AI client and the same usage control as chat. */
export function documentsDependencies(): DocumentsGateDependencies {
  if (gate) return gate;
  const base = gateDependencies();
  const proposals = proposalsGateDependencies();
  const { chat } = chatDependencies();
  const batches = new RepositoryBatchesSql();
  gate = {
    verifier: base.verifier,
    processing: {
      executor: base.executor, documents: new RepositoryDocumentsSql(), batches, storage: storage(), ai: chat.ai, usage: chat.usage,
      proposals: { repo: proposals.proposals, snapshot: proposals.snapshot, clock: base.clock, ids: base.ids }, ids: base.ids,
    },
    decision: { executor: base.executor, batches, confirmation: proposals, clock: base.clock },
  };
  return gate;
}
