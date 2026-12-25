import { NextResponse } from 'next/server';
import { getProxyContext, proxyError } from '@/lib/proxy';
import { loadWall } from '@/lib/wall-source';

/** Reading polled by the presence screen. The API decides who may see whom. */
export async function GET(request: Request) {
  const context = await getProxyContext(request, false);
  if (context instanceof NextResponse) return context;
  try {
    return NextResponse.json(await loadWall(context.token), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return proxyError(error, context.messages, context.messages.dashboard.error);
  }
}
