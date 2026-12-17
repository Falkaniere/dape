// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { EnvioDeDocumento } from '@/componentes/documentos/envio-de-documento';

const meios = [{ id: 'cart', nome: 'Itaú', tipo: 'cartao' as const }];
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });
const pdf = () => {
  const bytes = new TextEncoder().encode('%PDF-1.4 x');
  const f = new File([bytes], 'f.pdf', { type: 'application/pdf' });
  Object.defineProperty(f, 'arrayBuffer', { value: async () => bytes.buffer });
  return f;
};

function roteador(processar: Response) {
  return vi.fn<typeof fetch>(async (url) => {
    if (String(url) === '/api/documentos') return json(201, { documento_id: 'd1', origem: 'pdf' });
    return processar;
  });
}

describe('EnvioDeDocumento', () => {
  it('envia o arquivo, lê com o meio escolhido e mostra a revisão do lote', async () => {
    const enviar = roteador(json(200, { tipo: 'lote', loteId: 'l1', conciliacao: { tipo: 'sem_total' }, avisos: [], itens: [{ propostaId: 'p1', status: 'pendente', resumo: 'R$ 10,00 · CAFE', efeitos: [], faltando: [], suspeitasDuplicata: [], marcadaPorPadrao: true }] }));
    const user = userEvent.setup();
    render(<EnvioDeDocumento meios={meios} enviar={enviar} />);
    await user.selectOptions(screen.getByLabelText('De qual conta ou cartão é o documento?'), 'cart');
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), pdf());
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    expect(await screen.findByRole('checkbox', { name: /CAFE/ })).toBeChecked();
    const chamada = enviar.mock.calls.find((c) => String(c[0]).includes('/processar')) as [string, RequestInit];
    expect(chamada[0]).toBe('/api/documentos/d1/processar');
    expect(JSON.parse(chamada[1].body as string)).toEqual({ meio_id: 'cart' });
  });

  it('falha de IA mostra o aviso e abre o formulário manual', async () => {
    const enviar = roteador(json(200, { tipo: 'falha', motivo: 'recusa', texto: 'Não posso ajudar com esse pedido.' }));
    const user = userEvent.setup();
    render(<EnvioDeDocumento meios={meios} enviar={enviar} />);
    await user.upload(screen.getByLabelText('Escolha uma foto ou um PDF'), pdf());
    await user.click(await screen.findByRole('button', { name: 'Ler o documento' }));
    expect(await screen.findByText('Não posso ajudar com esse pedido.')).toBeInTheDocument();
    expect(screen.getByLabelText('O que foi')).toBeInTheDocument();
    expect(JSON.parse((enviar.mock.calls.find((c) => String(c[0]).includes('/processar'))?.[1] as RequestInit).body as string)).toEqual({ meio_id: null });
  });
});
