import { NextResponse, type NextRequest } from 'next/server';
import { pagePolicy } from '@/lib/csp';

/** Next.js reads the nonce from the request header and adds it to its scripts. */
export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = pagePolicy(nonce, process.env.NODE_ENV !== 'production');
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

export const config = {
  // Files and data. The receipt checker is a standalone page: next.config.js.
  matcher: ['/((?!api/|_next/|media/|icons/|.*\\.[a-z0-9]+$).*)'],
};
