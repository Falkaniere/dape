import type { Tx } from '../../ports/db-transaction-executor';
import type { InvitesRepository, SignupRepository, WaitlistEntry } from '../../ports/waitlist-repository';
import { sqlOf } from './with-user-db-transaction';

export class WaitlistRepositorySql implements SignupRepository, InvitesRepository {
  async isInviteOnly(tx: Tx): Promise<boolean> {
    const [r] = await sqlOf(tx)<{ closed: boolean }[]>`select app.is_invite_only() as closed`;
    return r?.closed === true;
  }

  async join(tx: Tx, email: string): Promise<void> {
    await sqlOf(tx)`select app.join_waitlist(${email})`;
  }

  /** RLS shows each user only their own row. */
  async isAdmin(tx: Tx): Promise<boolean> {
    return (await sqlOf(tx)`select 1 from app.admins limit 1`).length > 0;
  }

  async list(tx: Tx): Promise<WaitlistEntry[]> {
    const lines = await sqlOf(tx)<{ email: string; created_at: Date | string; invited_at: Date | string | null }[]>`
      select email, created_at, invited_at from app.list_waitlist()`;
    return lines.map((l) => ({
      email: l.email, joinedAt: new Date(l.created_at).toISOString(), invitedAt: l.invited_at === null ? null : new Date(l.invited_at).toISOString(),
    }));
  }

  async invite(tx: Tx, email: string): Promise<void> {
    await sqlOf(tx)`select app.invite(${email})`;
  }

  async remove(tx: Tx, email: string): Promise<void> {
    await sqlOf(tx)`select app.remove_from_waitlist(${email})`;
  }
}
