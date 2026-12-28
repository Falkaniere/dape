import { expect, it } from 'vitest';
import { joined } from '@/components/joined';

it('joins a list the way it is read', () => {
  expect([[], ['a'], ['a', 'b'], ['a', 'b', 'c']].map(joined)).toEqual(['', 'a', 'a e b', 'a, b e c']);
});
