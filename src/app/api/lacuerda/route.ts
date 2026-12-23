import { unstable_cache } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { createRequester, searchLaCuerda, type ReadPage } from '@/lib/lacuerda';

export const maxDuration = 30;

const DAY = 86_400;
const TIME_LIMIT = 25_000;

// Uno solo para todas las búsquedas de esta instancia: así los 5 s también valen entre dos personas.
const request = createRequester();

export async function GET({ nextUrl }: NextRequest) {
  const deadline = Date.now() + TIME_LIMIT;
  // Se guarda la página y no la respuesta: si no alcanza el tiempo, la próxima búsqueda sigue desde ahí.
  const read: ReadPage = (url, kind) =>
    unstable_cache(() => request(url, deadline), ['lacuerda', url], { revalidate: kind === 'index' ? 7 * DAY : DAY })();

  const { status, body } = await searchLaCuerda(
    nextUrl.searchParams.get('titulo') ?? '',
    nextUrl.searchParams.get('artista') ?? '',
    read,
  );
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
