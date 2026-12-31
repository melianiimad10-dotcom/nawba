import { NextResponse } from 'next/server';
import { loadControl } from '@/lib/control';
import { getProxyContext, proxyError } from '@/lib/proxy';

/** Snapshot polled by the control room. */
export async function GET(request: Request) {
  const context = await getProxyContext(request, false);
  if (context instanceof NextResponse) return context;
  try {
    return NextResponse.json(await loadControl(context.token), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return proxyError(error, context.messages, context.messages.dashboard.error);
  }
}
