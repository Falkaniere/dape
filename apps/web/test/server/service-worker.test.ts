import { describe, expect, it } from 'vitest';
import { ehRotaDeApi, regrasDeCache } from '@/sw/regras-de-cache';

const requisicao = (caminho: string, destino = 'document') =>
  ({ url: new URL(`https://app.exemplo${caminho}`), request: { destination: destino } as Request });

describe('service worker: nunca cacheia /api', () => {
  it('reconhece rotas de API', () => {
    expect(ehRotaDeApi(new URL('https://app.exemplo/api/mapa'))).toBe(true);
    expect(ehRotaDeApi(new URL('https://app.exemplo/api'))).toBe(true);
    expect(ehRotaDeApi(new URL('https://app.exemplo/apiario'))).toBe(false);
  });
  it('a 1ª regra manda /api para a rede, sem cache', () => {
    const [primeira] = regrasDeCache;
    expect(primeira?.estrategia).toBe('somente_rede');
    expect(primeira?.casa(requisicao('/api/chat', 'empty') as never)).toBe(true);
  });
  it('nenhuma regra de cache casa com /api, qualquer destino', () => {
    for (const destino of ['script', 'style', 'image', 'font', 'document', 'empty']) {
      const cacheaveis = regrasDeCache.filter((r) => r.estrategia !== 'somente_rede' && r.casa(requisicao('/api/mapa', destino) as never));
      expect(cacheaveis, destino).toEqual([]);
    }
  });
  it('estáticos do shell são servidos do cache com revalidação', () => {
    const r = regrasDeCache.find((x) => x.estrategia === 'revalidar' && x.casa(requisicao('/_next/static/a.js', 'script') as never));
    expect(r).toBeDefined();
  });
});
