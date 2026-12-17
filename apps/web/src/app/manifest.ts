import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'dápé',
    short_name: 'dápé',
    description: 'Saia do buraco um mês de cada vez.',
    lang: 'pt-BR',
    start_url: '/mapa',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#FFC02E',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
