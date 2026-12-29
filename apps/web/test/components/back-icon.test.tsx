// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { BackIcon } from '@/components/back-icon';

describe('BackIcon', () => {
  it('is decoration: the link or button around it has the name', () => {
    expect(render(<BackIcon />).container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
