// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { Consentimento } from '@/app/(app)/conversa/consentimento';

describe('Consentimento', () => {
  it('mostra o termo e só habilita o botão depois do aceite', async () => {
    const user = userEvent.setup();
    render(<Consentimento termo="Texto do termo" versao="v1" enviar={vi.fn() as never} />);
    expect(screen.getByText('Texto do termo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aceitar e continuar' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: 'Aceitar e continuar' })).toBeEnabled();
  });
  it('envia a versão do termo para a rota de consentimento', async () => {
    const enviar = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    const user = userEvent.setup();
    render(<Consentimento termo="t" versao="v1" enviar={enviar as never} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));
    const [url, init] = enviar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/ia/consentimento');
    expect(JSON.parse(init.body as string)).toEqual({ versao: 'v1' });
  });
  it('oferece o caminho manual', () => {
    render(<Consentimento termo="t" versao="v1" enviar={vi.fn() as never} />);
    expect(screen.getByRole('link', { name: /Lance manualmente em Contas/ })).toHaveAttribute('href', '/contas');
  });
  it('erro do servidor aparece como alerta', async () => {
    const enviar = vi.fn(async () => new Response('{"erro":{"mensagem":"Esse termo mudou."}}', { status: 422 }));
    const user = userEvent.setup();
    render(<Consentimento termo="t" versao="v0" enviar={enviar as never} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse termo mudou.');
  });
});
