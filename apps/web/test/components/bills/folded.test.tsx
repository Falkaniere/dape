// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Folded } from '@/components/bills/folded';

it('starts closed, or open when asked', () => {
  const { rerender } = render(<Folded summary="Pagas">dentro</Folded>);
  expect(screen.getByRole('group')).not.toHaveAttribute('open');
  rerender(<Folded summary="Pagas" open>dentro</Folded>);
  expect(screen.getByRole('group')).toHaveAttribute('open');
});
