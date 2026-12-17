// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SeletorArquivo } from '@/componentes/documentos/seletor-arquivo';
import { desbloquearPdf } from '@/cliente/pdf/desbloquear';

const SENHA = 'senha-de-teste';
const pasta = resolve(__dirname, '../../fixtures/sinteticos');
const lerFixture = (n: string) => new Uint8Array(readFileSync(resolve(pasta, n)));
const arquivo = (bytes: Uint8Array, nome: string, tipo: string) => {
  const f = new File([bytes as BlobPart], nome, { type: tipo });
  Object.defineProperty(f, 'arrayBuffer', { value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  return f;
};
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });

describe('SeletorArquivo', () => {
  it('foto/PDF livre sobe direto para /api/documentos', async () => {
    const enviar = vi.fn<typeof fetch>(async () => json(201, { documento_id: 'd1', origem: 'pdf' }));
    const aoEnviar = vi.fn();
    const user = userEvent.setup();
    render(<SeletorArquivo enviar={enviar} aoEnviar={aoEnviar} precisaDeSenha={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), arquivo(lerFixture('fatura-sem-senha.pdf'), 'fatura.pdf', 'application/pdf'));
    await waitFor(() => expect(aoEnviar).toHaveBeenCalledWith('d1'));
    expect(enviar.mock.calls[0]?.[0]).toBe('/api/documentos');
    expect((enviar.mock.calls[0]?.[1]?.body as FormData).get('arquivo')).toBeInstanceOf(File);
  });

  it('arquivo repetido mostra "Este arquivo já foi enviado."', async () => {
    const user = userEvent.setup();
    render(<SeletorArquivo enviar={vi.fn(async () => json(200, { duplicado: true, documento_id: 'd1', mensagem: 'Este arquivo já foi enviado.' }))} precisaDeSenha={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), arquivo(new Uint8Array([0xff, 0xd8, 0xff, 0]), 'foto.jpg', 'image/jpeg'));
    expect(await screen.findByText('Este arquivo já foi enviado.')).toBeInTheDocument();
  });

  it('PDF com senha: pede a senha, nada vai à rede antes, e só o PDF desbloqueado é enviado (a senha nunca aparece em corpo nem URL)', async () => {
    const enviar = vi.fn<typeof fetch>(async () => json(201, { documento_id: 'd2', origem: 'pdf' }));
    const aoEnviar = vi.fn();
    const user = userEvent.setup();
    render(<SeletorArquivo enviar={enviar} aoEnviar={aoEnviar} />);
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), arquivo(lerFixture('fatura-com-senha.pdf'), 'fatura.pdf', 'application/pdf'));
    await screen.findByLabelText('Senha do PDF');
    expect(enviar).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Senha do PDF'), 'errada');
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A senha não confere');
    expect(enviar).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Senha do PDF'), SENHA);
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    await waitFor(() => expect(aoEnviar).toHaveBeenCalledWith('d2'));
    expect(enviar).toHaveBeenCalledTimes(1);
    const [url, init] = enviar.mock.calls[0] as [string, RequestInit];
    const enviado = (init.body as FormData).get('arquivo') as File;
    const bytesEnviados = await new Promise<Uint8Array>((ok) => {
      const leitor = new FileReader();
      leitor.onload = () => ok(new Uint8Array(leitor.result as ArrayBuffer));
      leitor.readAsArrayBuffer(enviado);
    });
    expect(url).not.toContain(SENHA);
    expect(new TextDecoder('latin1').decode(bytesEnviados)).not.toContain(SENHA);
    expect(new TextDecoder('latin1').decode(bytesEnviados)).not.toContain('/Encrypt');
    expect((await desbloquearPdf(bytesEnviados, '')).tipo).toBe('ok'); // abre sem senha
  });

  it('erro do servidor aparece como mensagem', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<SeletorArquivo enviar={vi.fn(async () => json(422, { erro: { mensagem: 'Esse tipo de arquivo não é aceito.' } }))} precisaDeSenha={async () => false} />);
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), arquivo(new Uint8Array([1, 2, 3]), 'x.exe', 'application/octet-stream'));
    expect(await screen.findByText('Esse tipo de arquivo não é aceito.')).toBeInTheDocument();
  });
});
