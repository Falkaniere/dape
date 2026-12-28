// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { CheckIcon, ChevronIcon, EmptyIcon, PlusIcon, WarningIcon } from '@/components/now/icons';

describe('now icons', () => {
  it('are decorative: the words beside them carry the meaning', () => {
    const { container } = render(<><CheckIcon /><ChevronIcon /><EmptyIcon /><PlusIcon /><WarningIcon /></>);
    const icons = [...container.querySelectorAll('svg')];
    expect(icons).toHaveLength(5);
    for (const i of icons) expect(i).toHaveAttribute('aria-hidden', 'true');
  });
});
