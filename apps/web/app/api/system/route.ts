import { proxyJson } from '@/lib/proxy';

/** Server health, polled by the servers page. */
export function GET(request: Request) {
  return proxyJson(request, '/api/system/status', {}, 'Failed');
}
