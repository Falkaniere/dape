// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StepProgress } from '@/components/first-run/step-progress';

describe('StepProgress', () => {
  it('says in words which step it is and fills the bars up to it', () => {
    const { container } = render(<StepProgress current="card" />);
    expect(screen.getByText('Passo 2 de 4: renda, cartão, contas fixas e saldo')).toBeInTheDocument();
    expect([...container.querySelectorAll('[data-reached]')].map((b) => b.getAttribute('data-reached'))).toEqual(['true', 'true', 'false', 'false']);
  });
});
