// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { civilDate } from '@dape/core';
import { DayBadge } from '@/components/bills/day-badge';

it('shows the day and the weekday, or that there is no day', () => {
  const { container, rerender } = render(<DayBadge date={civilDate('2027-01-15')} />);
  expect(container).toHaveTextContent('15 sex');
  rerender(<DayBadge date={null} />);
  expect(container).toHaveTextContent('– sem dia');
});
