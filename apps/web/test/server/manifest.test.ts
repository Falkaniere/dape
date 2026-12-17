import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';

describe('manifest do PWA', () => {
  const m = manifest();
  it('é instalável: nome, start_url, display standalone e ícones 192 e 512', () => {
    expect(m.name).toBe('dápé');
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('/mapa');
    const tamanhos = (m.icons ?? []).map((i) => i.sizes);
    expect(tamanhos).toEqual(expect.arrayContaining(['192x192', '512x512']));
  });
  it('usa as cores da identidade', () => {
    expect(m.theme_color).toBe('#FFC02E');
    expect(m.lang).toBe('pt-BR');
  });
});
