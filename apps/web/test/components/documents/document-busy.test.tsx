// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DocumentBusyContext, useReportDocumentBusy } from '@/components/documents/document-busy';

function Probe({ busy }: { busy: boolean }) {
  useReportDocumentBusy(busy);
  return null;
}

describe('useReportDocumentBusy', () => {
  it('reports each change, and frees the chat when it unmounts', () => {
    const report = vi.fn();
    const ui = (busy: boolean) => <DocumentBusyContext value={report}><Probe busy={busy} /></DocumentBusyContext>;
    const { rerender, unmount } = render(ui(true));
    expect(report).toHaveBeenLastCalledWith(true);
    rerender(ui(false));
    expect(report).toHaveBeenLastCalledWith(false);
    rerender(ui(true));
    unmount();
    expect(report).toHaveBeenLastCalledWith(false);
  });

  it('does nothing outside the chat', () => {
    expect(() => render(<Probe busy />)).not.toThrow();
  });
});
