// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LineOwner } from '@/components/documents/line-owner';

it('asks whose it is and takes it back', async () => {
  const onOwner = vi.fn();
  const { rerender } = render(<LineOwner line="Farmácia" owner={undefined} onOwner={onOwner} />);
  await userEvent.click(screen.getByRole('button', { name: 'De outra pessoa: Farmácia' }));
  await userEvent.type(screen.getByLabelText('De quem é?'), '   {Enter}');
  expect(onOwner).not.toHaveBeenCalled();
  await userEvent.type(screen.getByLabelText('De quem é?'), 'Bia{Enter}');
  expect(onOwner).toHaveBeenCalledWith('Bia');
  rerender(<LineOwner line="Farmácia" owner="Bia" onOwner={onOwner} />);
  await userEvent.click(screen.getByRole('button', { name: 'É minha: Farmácia' }));
  expect(onOwner).toHaveBeenLastCalledWith(null);
});
