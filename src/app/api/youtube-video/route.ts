import { NextRequest, NextResponse } from 'next/server';

/** El título y el canal de un video, como los muestra YouTube. No usa la clave ni el cupo de las búsquedas. */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id') ?? '';
  if (!/^[\w-]{11}$/.test(id)) return NextResponse.json({ error: 'Falta el video' }, { status: 400 });

  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`, {
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 86400 },
    });
    if (!res.ok) return NextResponse.json({ error: 'YouTube no dio los datos del video' }, { status: 502 });
    const { title, author_name: channel } = await res.json();
    return NextResponse.json({ title, channel });
  } catch {
    return NextResponse.json({ error: 'No se pudo consultar YouTube' }, { status: 502 });
  }
}
