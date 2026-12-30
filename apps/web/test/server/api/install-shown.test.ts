import { expect, it } from 'vitest';
import { POST } from '@/app/api/install/shown/route';

it('keeps for 400 days, where the page can read it, that the invitation was shown', () => {
  const cookie = POST().headers.get('set-cookie');
  expect(cookie).toContain('dape-install-shown=1');
  expect(cookie).toMatch(/Max-Age=34560000/i);
  expect(cookie).not.toMatch(/HttpOnly/i);
});
