// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Brand } from '@/components/brand';

describe('Brand', () => {
  it('says the name and keeps the drawing out of the accessibility tree', () => {
    const { container } = render(<Brand />);
    expect(screen.getByText('dápé')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
