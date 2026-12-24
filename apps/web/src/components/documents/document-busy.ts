'use client';

import { createContext, useContext, useEffect } from 'react';

/** The chat gives this callback to whatever is in the attachment panel; outside the chat nobody listens. */
export const DocumentBusyContext = createContext<(busy: boolean) => void>(() => undefined);

/** Tells the chat that a document is being sent or read, so it stops taking messages. */
export function useReportDocumentBusy(busy: boolean): void {
  const report = useContext(DocumentBusyContext);
  useEffect(() => {
    report(busy);
    return () => report(false);
  }, [busy, report]);
}
