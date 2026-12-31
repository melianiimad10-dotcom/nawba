import { addHolidaysSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/holidays',
    'POST',
    addHolidaysSchema,
    (messages) => messages.errors.generic,
    201,
  );
}
