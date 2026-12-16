import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { API_URL, apiFetch, ApiError } from './api';
import { SESSION_COOKIE } from './constants';
import { getMessages } from './i18n/messages';
import type { Messages } from './i18n/messages/ar';
import { getLocale } from './i18n/server';
import { resolveApiErrorMessage } from './api-error';
import { isSameOrigin } from './security';

interface ProxyContext {
  token: string;
  messages: Messages;
}

/** Login can create a session and logout must also work after expiry. */
export async function getWriteMessages(request: Request) {
  const messages = getMessages(await getLocale());
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { message: messages.errors.forbidden },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  return messages;
}

/**
 * Reject cross-origin writes before reading the session cookie. A missing
 * session produces a localized HTTP response that the caller can return
 * directly without contacting the API.
 */
export async function getProxyContext(
  request: Request,
  mutation: boolean,
): Promise<ProxyContext | NextResponse> {
  const messages = mutation
    ? await getWriteMessages(request)
    : getMessages(await getLocale());
  if (messages instanceof NextResponse) return messages;

  const token = (await cookies()).get(SESSION_COOKIE)?.value;

  if (!token) {
    return NextResponse.json({ message: messages.errors.unauthorized }, { status: 401 });
  }

  return { token, messages };
}

/**
 * Preserve upstream status codes for the caller while replacing backend
 * details with translated messages. Transport failures have no API
 * status and surface as a gateway failure.
 */
export function proxyError(
  error: unknown,
  messages: Messages,
  fallback: string,
): NextResponse {
  if (error instanceof ApiError) {
    const message = resolveApiErrorMessage(
      error.status,
      messages.errors,
      error.status === 404 ? messages.errors.notFound : fallback,
    );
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

/**
 * Pass the session as a bearer credential only on the server. A route
 * can choose its own successful HTTP status because creation endpoints
 * and updates share this JSON transport.
 */
export async function proxyJson(
  request: Request,
  path: string,
  init: RequestInit,
  fallback: string,
  successStatus = 200,
): Promise<NextResponse> {
  const context = await getProxyContext(request, (init.method ?? 'GET') !== 'GET');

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

/**
 * Forward the report media type and download name while keeping session
 * and backend headers private. This path reads text and is intended for
 * text-based exports, including spreadsheet-compatible markup.
 */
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
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = Array.isArray(body?.message)
      ? body.message.join('; ')
      : (body?.message ?? fallback);
    return proxyError(new ApiError(response.status, message), context.messages, fallback);
  }

  const headers = new Headers();
  headers.set('Cache-Control', 'no-store');
  const contentType = response.headers.get('content-type');
  const disposition = response.headers.get('content-disposition');
  if (contentType) headers.set('Content-Type', contentType);
  if (disposition) headers.set('Content-Disposition', disposition);

  return new NextResponse(await response.text(), { headers });
}

type BodySchema = {
  safeParse(value: unknown): { success: false } | { success: true; data: unknown };
};

/**
 * Keep validation and serialization together. Schemas can strip unknown keys
 * or normalize input, so forwarding the original body would bypass the contract.
 * Authentication, origin checks and error mapping stay in proxyJson.
 */
export async function proxyMutation(
  request: Request,
  path: string,
  method: 'POST' | 'PATCH',
  schema: BodySchema,
  fallback: (messages: Messages) => string,
  successStatus = 200,
) {
  const messages = getMessages(await getLocale());
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return proxyJson(
    request,
    path,
    { method, body: JSON.stringify(parsed.data) },
    fallback(messages),
    successStatus,
  );
}

/**
 * These routes authenticate before inspecting the payload. Preserve the
 * caller's own connection message and optional conflict translation.
 */
export async function submitWithSession(
  context: ProxyContext,
  path: string,
  init: RequestInit,
  options: {
    failure: string;
    network: string;
    conflict?: string;
    status?: number;
  },
) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const result = await apiFetch<unknown>(path, init, context.token);
    return NextResponse.json(result, {
      status: options.status ?? 200,
      headers,
    });
  } catch (error) {
    if (!(error instanceof ApiError)) {
      return NextResponse.json({ message: options.network }, { status: 502, headers });
    }
    const fallback =
      error.status === 409 ? (options.conflict ?? options.failure) : options.failure;
    const message = resolveApiErrorMessage(error.status, context.messages.errors, fallback);
    return NextResponse.json({ message }, { status: error.status, headers });
  }
}

/** Encode a dynamic ID once before inserting it into a server-owned path. */
export function mutationById(
  method: 'POST' | 'PATCH',
  schema: BodySchema,
  path: (id: string) => string,
  fallback: (messages: Messages) => string,
) {
  return async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    return proxyMutation(request, path(encodeURIComponent(id)), method, schema, fallback);
  };
}

/** Forward the original query string, including repeated keys, to a fixed collection. */
export function collectionGet(path: string, fallback: (messages: Messages) => string) {
  return async (request: Request) => {
    const messages = getMessages(await getLocale());
    return proxyJson(
      request,
      path + new URL(request.url).search,
      { method: 'GET' },
      fallback(messages),
    );
  };
}

/** Return the same localized response for an unreadable body or an invalid query. */
export function validationError(messages: Messages) {
  return NextResponse.json(
    { message: messages.errors.validation },
    { status: 400, headers: { 'Cache-Control': 'no-store' } },
  );
}

/** A route may trigger an action without sending a body to the API. */
export function actionPost<Key extends string>(
  key: Key,
  path: (value: string) => string,
  failure: (messages: Messages) => string,
) {
  return async (request: Request, context: { params: Promise<Record<Key, string>> }) => {
    const params = await context.params;
    const messages = getMessages(await getLocale());
    return proxyJson(
      request,
      path(encodeURIComponent(params[key])),
      { method: 'POST' },
      failure(messages),
    );
  };
}
