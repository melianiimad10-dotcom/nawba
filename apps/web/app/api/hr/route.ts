import { proxyMutation } from '@/lib/proxy';
import { recordSchema } from '@nawba/shared';
export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/hr',
    'POST',
    recordSchema,
    (m) => m.errors.validation,
    201,
  );
}
