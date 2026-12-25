import { createCameraSchema } from '@nawba/shared';
import { collectionGet, proxyMutation } from '@/lib/proxy';

export const GET = collectionGet('/api/cameras', (messages) => messages.errors.generic);

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/cameras',
    'POST',
    createCameraSchema,
    (messages) => messages.errors.generic,
    201,
  );
}
