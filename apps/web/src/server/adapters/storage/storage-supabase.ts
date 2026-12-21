import type { UserStorage } from '../../ports/storage';

export const DOCUMENTS_BUCKET = 'documents';

/** Supabase Storage through the REST API, with the user's own JWT (the bucket policy decides). Never uses service_role. */
export class StorageSupabase implements UserStorage {
  constructor(
    private readonly projectUrl: string,
    private readonly keyPublic: string,
    private readonly find: typeof fetch = (...a) => fetch(...a),
  ) {}

  async send(token: string, path: string, bytes: Uint8Array, mime: string): Promise<void> {
    const response = await this.find(`${this.projectUrl}/storage/v1/object/${DOCUMENTS_BUCKET}/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: this.keyPublic, 'Content-Type': mime, 'x-upsert': 'false' },
      body: bytes as unknown as BodyInit,
    });
    if (!response.ok) throw new Error(`storage_${response.status}`);
  }

  async download(token: string, path: string): Promise<Uint8Array> {
    const response = await this.find(`${this.projectUrl}/storage/v1/object/authenticated/${DOCUMENTS_BUCKET}/${path}`, {
      headers: { Authorization: `Bearer ${token}`, apikey: this.keyPublic },
    });
    if (!response.ok) throw new Error(`storage_${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }
}
