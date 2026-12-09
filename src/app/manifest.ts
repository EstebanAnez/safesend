import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SafeSend',
    short_name: 'SafeSend',
    description:
      'Confirmation of Payee for stablecoin payouts. Every address is signed by its owner before money moves.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F3F6F5',
    theme_color: '#007A75',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/brand/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
