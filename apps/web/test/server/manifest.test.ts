import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';

describe('PWA manifest', () => {
  const m = manifest();
  it('is installable: name, start_url, display standalone and 192 and 512 icons', () => {
    expect(m.name).toBe('dápé');
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('/map');
    const sizes = (m.icons ?? []).map((i) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  });
  it('uses the identity colors', () => {
    expect(m.theme_color).toBe('#FFC02E');
    expect(m.lang).toBe('pt-BR');
  });
});
