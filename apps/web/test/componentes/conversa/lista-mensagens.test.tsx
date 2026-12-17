// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { ListaMensagens } from '@/componentes/conversa/lista-mensagens';

describe('ListaMensagens', () => {
  it('vazia convida a escrever', () => {
    render(<ListaMensagens mensagens={[]} />);
    expect(screen.getByText(/mercado 84,90/)).toBeInTheDocument();
  });

  it('mostra mensagens como texto puro (HTML não é interpretado) e o cartão sob a mensagem do usuário', () => {
    const { container } = render(
      <ListaMensagens
        mensagens={[
          { id: 'm1', papel: 'usuario', texto: '<img src=x onerror=alert(1)> mercado 84,90', cartoes: [{ id: 'p1', mensagemId: 'm1', status: 'pendente', lancamentoId: null, descricao: 'Mercado', valor: 'R$ 84,90', parcelas: 1, data: null, meio: null }] },
          { id: 'm2', papel: 'assistente', texto: 'Anotei. Está certo?', cartoes: [] },
        ]}
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(/onerror/)).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Proposta: Mercado' })).toBeInTheDocument();
    expect(screen.getByText('Anotei. Está certo?')).toBeInTheDocument();
  });
});
