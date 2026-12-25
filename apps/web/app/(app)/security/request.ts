/** Returns the answer, or the kind of failure. */
export async function securityRequest<T>(
  path: string,
  method: 'POST' | 'DELETE',
  body?: object,
): Promise<{ data: T } | { failure: 'error' | 'network' }> {
  try {
    const response = await fetch(`/api/auth/security/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.ok) return { data: (await response.json()) as T };
    return { failure: response.status >= 500 ? 'network' : 'error' };
  } catch {
    return { failure: 'network' };
  }
}
