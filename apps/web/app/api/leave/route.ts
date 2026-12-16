import { createLeaveRequestSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/leave/requests',
    'POST',
    createLeaveRequestSchema,
    (messages) => messages.me.leaveError,
    201,
  );
}
