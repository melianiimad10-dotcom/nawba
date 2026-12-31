/** The last address is the one added by our own proxy, not by the visitor. */
export function clientAddress(request: Request): Record<string, string> {
  const address = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return address ? { 'X-Forwarded-For': address } : {};
}
