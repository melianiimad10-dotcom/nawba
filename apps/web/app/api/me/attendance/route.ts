import { selfAttendanceEventSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/me/attendance/events',
    'POST',
    selfAttendanceEventSchema,
    (messages) => messages.me.actionError,
    201,
  );
}
