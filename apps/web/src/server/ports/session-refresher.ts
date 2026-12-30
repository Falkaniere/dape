export interface SessionCookie {
  name: string;
  value: string;
  options: Record<string, unknown>;
}

/** What the browser has to be told. No cookies: nothing changed. */
export interface SessionRefresh {
  cookies: SessionCookie[];
  /** They go with the cookies: a response with a session must never be cached. */
  headers: Record<string, string>;
}

export interface SessionRefresher {
  /** Trades the refresh token for a new session. A refused token comes back as the removal of the cookies. */
  refresh(cookies: Readonly<Record<string, string>>): Promise<SessionRefresh>;
}
