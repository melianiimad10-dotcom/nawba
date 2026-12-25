import { NextResponse } from 'next/server';
import { API_URL, ApiError } from '@/lib/api';
import { getProxyContext, proxyError } from '@/lib/proxy';

/** Actions of the camera API answer 204, which has no JSON body to forward. */
export function emptyPost(path: (id: string) => string) {
  return async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const session = await getProxyContext(request, true);
    if (session instanceof NextResponse) return session;
    const { token, messages } = session;
    try {
      const response = await fetch(`${API_URL}${path(encodeURIComponent(id))}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!response.ok) throw new ApiError(response.status, 'Camera action failed.');
      return new NextResponse(null, {
        status: 204,
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch (error) {
      return proxyError(error, messages, messages.errors.generic);
    }
  };
}
