import { createOvertimeRequestSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/overtime/requests',
    'POST',
    createOvertimeRequestSchema,
    (messages) => messages.me.overtimeError,
    201,
  );
}
