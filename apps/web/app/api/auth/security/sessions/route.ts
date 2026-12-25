import { proxyJson } from '@/lib/proxy';

/** Signs out every device but this one. */
export function DELETE(request: Request) {
  return proxyJson(request, '/api/auth/security/sessions', { method: 'DELETE' }, 'Failed');
}
