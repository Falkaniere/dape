// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormularioLancamento } from '@/componentes/contas/formulario-lancamento';

const meios = [{ id: 'c1', nome: 'Conta Itaú', tipo: 'conta' as const }, { id: 'k1', nome: 'Itaú Visa', tipo: 'cartao' as const }];
const resposta = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });

async function preencher(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Valor'), '1.800');
  await user.type(screen.getByLabelText('O que foi'), 'TV');
  await user.selectOptions(screen.getByLabelText('Conta ou cartão'), 'k1');
  await user.type(screen.getByLabelText('Parcelas (opcional)'), '10x');
}

beforeEach(() => {
  let n = 0;
  vi.stubGlobal('crypto', { randomUUID: () => `chave-${++n}` });
});

describe('FormularioLancamento', () => {
  it('envia a mesma entrada da IA (textos crus) com a idempotency_key', async () => {
    const enviar = vi.fn(async () => resposta(201, { lancamento_id: 'L1', resumo: 'R$ 1.800,00 em 10x · TV · hoje · Itaú Visa', efeitos: ['Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.'] }));
    const user = userEvent.setup();
    render(<FormularioLancamento meios={meios} enviar={enviar as never} />);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    const [url, init] = enviar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/lancamentos');
    expect(JSON.parse(init.body as string)).toMatchObject({
      idempotency_key: 'chave-1', tipo: 'despesa', valor_texto: '1.800', descricao: 'TV', meio_id: 'k1', parcelas_texto: '10x', data_texto: null,
    });
    expect(await screen.findByText(/Salvei: R\$ 1\.800,00 em 10x/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  });

  it('o botão fica desabilitado durante o envio: clique duplo envia uma vez', async () => {
    let liberar: (r: Response) => void = () => undefined;
    const enviar = vi.fn(() => new Promise<Response>((r) => { liberar = r; }));
    const user = userEvent.setup();
    render(<FormularioLancamento meios={meios} enviar={enviar as never} />);
    await preencher(user);
    await user.dblClick(screen.getByRole('button', { name: 'Salvar' }));
    expect(enviar).toHaveBeenCalledTimes(1);
    liberar(resposta(201, { lancamento_id: 'L1', resumo: 'x', efeitos: [] }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled());
  });

  it('desfazer chama a rota e some com o card', async () => {
    const enviar = vi.fn(async (url: string) => (url === '/api/lancamentos' ? resposta(201, { lancamento_id: 'L9', resumo: 'x', efeitos: [] }) : resposta(200, { desfeito: true })));
    const aoMudar = vi.fn();
    const user = userEvent.setup();
    render(<FormularioLancamento meios={meios} aoMudar={aoMudar} enviar={enviar as never} />);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));
    expect(enviar).toHaveBeenLastCalledWith('/api/lancamentos/L9/desfazer', { method: 'POST' });
    expect(await screen.findByText(/Desfeito\./)).toBeInTheDocument();
    expect(aoMudar).toHaveBeenCalledTimes(2);
  });

  it('mostra a pergunta quando falta dado (422)', async () => {
    const enviar = vi.fn(async () => resposta(422, { erro: { mensagem: 'Preciso do valor exato. Qual é, certinho?' } }));
    const user = userEvent.setup();
    render(<FormularioLancamento meios={meios} enviar={enviar as never} />);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Preciso do valor exato');
  });

  it('duplicata (409) oferece "Lançar mesmo assim" e reenvia com a confirmação', async () => {
    const enviar = vi.fn()
      .mockResolvedValueOnce(resposta(409, { suspeitas: ['"TV" de R$ 1.800,00 em 04/01/2027.'] }))
      .mockResolvedValueOnce(resposta(201, { lancamento_id: 'L2', resumo: 'ok', efeitos: [] }));
    const user = userEvent.setup();
    render(<FormularioLancamento meios={meios} enviar={enviar as never} />);
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Lançar mesmo assim' }));
    expect(JSON.parse((enviar.mock.calls[1] as [string, RequestInit])[1].body as string).confirmar_mesmo_assim).toBe(true);
    expect(await screen.findByText(/Salvei: ok/)).toBeInTheDocument();
  });
});
