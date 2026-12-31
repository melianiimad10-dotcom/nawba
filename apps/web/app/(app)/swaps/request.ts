export type SwapFailure =
  | 'session'
  | 'forbidden'
  | 'missing'
  | 'limited'
  | 'conflict'
  | 'invalid'
  | 'failed';

const FAILURE_BY_STATUS: ReadonlyMap<number, SwapFailure> = new Map<number, SwapFailure>([
  [400, 'invalid'],
  [401, 'session'],
  [403, 'forbidden'],
  [404, 'missing'],
  [409, 'conflict'],
  [422, 'invalid'],
  [429, 'limited'],
]);

const FAILED = { failure: 'failed' } as const;

/** Returns the answer, or the kind of failure. A success without a JSON body confirms nothing. */
export async function swapRequest<T>(
  path: string,
  body?: object,
): Promise<{ data: T } | { failure: SwapFailure }> {
  let response: Response;
  try {
    response = await fetch(`/api/swaps${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return FAILED;
  }

  if (!response.ok) {
    return { failure: FAILURE_BY_STATUS.get(response.status) ?? 'failed' };
  }

  try {
    const data: unknown = await response.json();
    if (data === null || data === undefined) return FAILED;
    return { data: data as T };
  } catch {
    return FAILED;
  }
}
