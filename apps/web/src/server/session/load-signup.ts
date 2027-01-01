import { signupDependencies } from '../waitlist-composition';

/** Whether an account needs an invitation. When the database does not answer, yes: the screen must not promise what the database may refuse. */
export async function loadInviteOnly(): Promise<boolean> {
  try {
    const { executor, signup } = signupDependencies();
    return await executor.withVisitorDbTransaction((tx) => signup.isInviteOnly(tx));
  } catch {
    return true;
  }
}
