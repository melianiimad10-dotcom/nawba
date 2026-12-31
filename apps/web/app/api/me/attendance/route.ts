import { selfAttendanceEventSchema } from '@nawba/shared';
import { proxyPunch } from '../../attendance/punch';

export async function POST(request: Request) {
  return proxyPunch(request, '/api/me/attendance/events', selfAttendanceEventSchema, (messages) => messages.me.actionError);
}
