import { proxyJson } from '@/lib/proxy';
import { NextResponse } from 'next/server';
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id))
    return new NextResponse(null, { status: 400 });
  return proxyJson(req, '/api/hr/' + id + '/history', {}, 'Nawba RH');
}
