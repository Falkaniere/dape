/** Sources whose purchases come with the statement they are on: the bank said the month, not the date. */
export const READ_FROM_DOCUMENT: ReadonlySet<string> = new Set(['pdf', 'spreadsheet', 'ofx', 'csv', 'open_finance']);

/** Whether the purchase came in a document that lists the whole period. */
export const isReadFromDocument = (t: { source: string; printedOnStatement?: boolean } | undefined): boolean =>
  t !== undefined && (READ_FROM_DOCUMENT.has(t.source) || t.printedOnStatement === true);
