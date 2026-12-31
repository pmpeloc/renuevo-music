import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Para saber con qué versión se midió el sonido de cada celular.
  env: { APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? '' },
  allowedDevOrigins: ['192.168.100.33'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'img.youtube.com' },
      { protocol: 'https', hostname: 'i.ytimg.com' },
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
  // La app se mudó a music.elrenuevo.ar. Del dominio anterior se redirigen solo las pantallas:
  // Presenter le pide a /api la lista del servicio y no sigue redirecciones, y /offline y los archivos
  // los usa el service worker de quien todavía tiene instalada la app anterior.
  // Temporal (307): una permanente queda guardada en el navegador y no se puede deshacer.
  async redirects() {
    return [
      {
        source: '/:path((?!api/|_next/|offline$|.*\\.).*)',
        has: [{ type: 'host', value: 'renuevo-music.vercel.app' }],
        destination: 'https://music.elrenuevo.ar/:path',
        permanent: false,
      },
    ];
  },
  // Headers para el service worker
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;
