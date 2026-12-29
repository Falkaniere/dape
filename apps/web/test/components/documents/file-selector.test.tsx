// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileSelector } from '@/components/documents/file-selector';
import { unlockPdf } from '@/client/pdf/unlock';

const PASSWORD = 'senha-de-teste';
const folder = resolve(__dirname, '../../fixtures/synthetic');
const readFixture = (n: string) => new Uint8Array(readFileSync(resolve(folder, n)));
const file = (bytes: Uint8Array, name: string, type: string) => {
  const f = new File([bytes as BlobPart], name, { type: type });
  Object.defineProperty(f, 'arrayBuffer', { value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  return f;
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('SeletorArquivo', () => {
  it('free photo/PDF goes straight up to /api/documents', async () => {
    const send = vi.fn<typeof fetch>(async () => json(201, { document_id: 'd1', source: 'pdf' }));
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<FileSelector send={send} onSend={onSend} needsPassword={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), file(readFixture('statement-without-password.pdf'), 'statement.pdf', 'application/pdf'));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('d1'));
    expect(send.mock.calls[0]?.[0]).toBe('/api/documents');
    expect((send.mock.calls[0]?.[1]?.body as FormData).get('file')).toBeInstanceOf(File);
  });

  it('a repeated file shows "Este arquivo já foi enviado."', async () => {
    const user = userEvent.setup();
    render(<FileSelector send={vi.fn(async () => json(200, { duplicate: true, document_id: 'd1', message: 'Este arquivo já foi enviado.' }))} needsPassword={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), file(new Uint8Array([0xff, 0xd8, 0xff, 0]), 'foto.jpg', 'image/jpeg'));
    expect(await screen.findByText('Este arquivo já foi enviado.')).toBeInTheDocument();
  });

  it('password PDF: asks for the password, nothing goes to the network before, and only the unlocked PDF is sent (the password never appears in body or URL)', async () => {
    const send = vi.fn<typeof fetch>(async () => json(201, { document_id: 'd2', source: 'pdf' }));
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<FileSelector send={send} onSend={onSend} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), file(readFixture('statement-with-password.pdf'), 'statement.pdf', 'application/pdf'));
    await screen.findByLabelText('Senha do PDF');
    expect(send).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Senha do PDF'), 'errada');
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A senha não confere');
    expect(send).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Senha do PDF'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('d2'));
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0] as [string, RequestInit];
    const sent = (init.body as FormData).get('file') as File;
    const bytesSent = await new Promise<Uint8Array>((ok) => {
      const reader = new FileReader();
      reader.onload = () => ok(new Uint8Array(reader.result as ArrayBuffer));
      reader.readAsArrayBuffer(sent);
    });
    expect(url).not.toContain(PASSWORD);
    expect(new TextDecoder('latin1').decode(bytesSent)).not.toContain(PASSWORD);
    expect(new TextDecoder('latin1').decode(bytesSent)).not.toContain('/Encrypt');
    expect((await unlockPdf(bytesSent, '')).type).toBe('ok'); // opens without a password
  });

  it('a server error shows up as a message', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<FileSelector send={vi.fn(async () => json(422, { error: { message: 'Esse tipo de arquivo não é aceito.' } }))} needsPassword={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), file(new Uint8Array([1, 2, 3]), 'x.exe', 'application/octet-stream'));
    expect(await screen.findByText('Esse tipo de arquivo não é aceito.')).toBeInTheDocument();
  });

  it('a repeated file with a batch to reopen goes to onDuplicate; without a listener, points to the chat', async () => {
    const send = vi.fn(async () => json(200, { duplicate: true, document_id: 'd1', batch_id: 'b1', message: 'Este arquivo já foi enviado.' }));
    const photo = () => file(new Uint8Array([0xff, 0xd8, 0xff, 0]), 'foto.jpg', 'image/jpeg');
    const onDuplicate = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<FileSelector send={send} onDuplicate={onDuplicate} needsPassword={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), photo());
    await waitFor(() => expect(onDuplicate).toHaveBeenCalledWith('b1'));
    expect(screen.queryByText('Este arquivo já foi enviado.')).toBeNull();
    rerender(<FileSelector send={send} needsPassword={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto, um PDF ou uma planilha'), photo());
    expect(await screen.findByText(/envie de novo pela Conversa/)).toBeInTheDocument();
  });

  it('reports the upload as busy and clears the input, so the same file can be chosen again', async () => {
    const onBusyChange = vi.fn();
    const user = userEvent.setup();
    render(<FileSelector send={vi.fn(async () => json(201, { document_id: 'd1' }))} onBusyChange={onBusyChange} needsPassword={async () => false} />);
    const input = screen.getByLabelText<HTMLInputElement>('Escolha uma foto, um PDF ou uma planilha');
    await user.upload(input, file(new Uint8Array([0xff, 0xd8, 0xff, 0]), 'foto.jpg', 'image/jpeg'));
    await screen.findByText('Recebi o arquivo.');
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
    expect(input.files).toHaveLength(0);
  });

  it('offers spreadsheets only where the account or card can be chosen', () => {
    const { rerender } = render(<FileSelector />);
    expect(screen.getByLabelText<HTMLInputElement>('Escolha uma foto, um PDF ou uma planilha').accept).toContain('.xlsx');
    rerender(<FileSelector spreadsheets={false} />);
    expect(screen.getByLabelText<HTMLInputElement>('Escolha uma foto ou um PDF').accept).not.toContain('csv');
  });
});
