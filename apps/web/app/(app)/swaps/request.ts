export type SwapFailure = 'conflict' | 'invalid' | 'failed';

const CONFLICT = 409;
const SERVER_ERROR = 500;

/** Returns the answer, or the kind of failure. */
export async function swapRequest<T>(
  path: string,
  body?: object,
): Promise<{ data: T } | { failure: SwapFailure }> {
  try {
    const response = await fetch(`/api/swaps${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.ok) return { data: (await response.json()) as T };
    if (response.status === CONFLICT) return { failure: 'conflict' };
    return { failure: response.status >= SERVER_ERROR ? 'failed' : 'invalid' };
  } catch {
    return { failure: 'failed' };
  }
}
