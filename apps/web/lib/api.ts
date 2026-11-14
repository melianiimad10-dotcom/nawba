const configuredApiUrl =
  process.env.API_URL ?? 'http://localhost:3001';

export const API_URL = configuredApiUrl
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { message?: string | string[] }
      | null;
    const message = Array.isArray(body?.message)
      ? body.message.join('; ')
      : body?.message ?? 'Request failed.';
    throw new ApiError(response.status, message);
  }

  return (await response.json()) as T;
}
