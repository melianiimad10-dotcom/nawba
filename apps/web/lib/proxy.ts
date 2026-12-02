import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { API_URL, apiFetch, ApiError } from './api';
import { SESSION_COOKIE } from './constants';
import { getMessages } from './i18n/messages';
import type { Messages } from './i18n/messages/ar';
import { getLocale } from './i18n/server';
import { isSameOrigin } from './security';

interface ProxyContext {
  token: string;
  messages: Messages;
}

export async function getProxyContext(
  request: Request,
  mutation: boolean,
): Promise<ProxyContext | NextResponse> {
  const messages = getMessages(await getLocale());

  if (mutation && !isSameOrigin(request)) {
    return NextResponse.json(
      { message: messages.errors.forbidden },
      { status: 403 },
    );
  }

  const token = (await cookies()).get(SESSION_COOKIE)?.value;

  if (!token) {
    return NextResponse.json(
      { message: messages.errors.unauthorized },
      { status: 401 },
    );
  }

  return { token, messages };
}

export function proxyError(
  error: unknown,
  messages: Messages,
  fallback: string,
): NextResponse {
  if (error instanceof ApiError) {
    const message =
      error.status === 401
        ? messages.errors.unauthorized
        : error.status === 403
          ? messages.errors.forbidden
          : error.status === 400
            ? messages.errors.validation
            : error.status === 404
              ? messages.errors.notFound
              : fallback;
    return NextResponse.json(
      { message },
      { status: error.status, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    { message: messages.errors.network },
    { status: 502, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function proxyJson(
  request: Request,
  path: string,
  init: RequestInit,
  fallback: string,
  successStatus = 200,
): Promise<NextResponse> {
  const context = await getProxyContext(
    request,
    (init.method ?? 'GET') !== 'GET',
  );

  if (context instanceof NextResponse) {
    return context;
  }

  try {
    const result = await apiFetch<unknown>(path, init, context.token);
    return NextResponse.json(result, {
      status: successStatus,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return proxyError(error, context.messages, fallback);
  }
}

export async function proxyFile(
  request: Request,
  path: string,
  fallback: string,
): Promise<NextResponse> {
  const context = await getProxyContext(request, false);

  if (context instanceof NextResponse) {
    return context;
  }

  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${context.token}` },
    cache: 'no-store',
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { message?: string | string[] }
      | null;
    const message = Array.isArray(body?.message)
      ? body.message.join('; ')
      : body?.message ?? fallback;
    return proxyError(
      new ApiError(response.status, message),
      context.messages,
      fallback,
    );
  }

  const headers = new Headers();
  headers.set('Cache-Control', 'no-store');
  const contentType = response.headers.get('content-type');
  const disposition = response.headers.get('content-disposition');
  if (contentType) headers.set('Content-Type', contentType);
  if (disposition) headers.set('Content-Disposition', disposition);

  return new NextResponse(await response.text(), { headers });
}
