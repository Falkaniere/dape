// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComingSoon } from '@/components/onboarding/coming-soon';

it('asks for the e-mail and leaves a way in for who has an account or an invitation', () => {
  render(<ComingSoon />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Em breve');
  expect(screen.getByLabelText('Seu e-mail')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Já tenho conta ou convite' })).toHaveAttribute('href', '/sign-in');
  expect(screen.queryByRole('link', { name: 'Começar' })).not.toBeInTheDocument();
});
