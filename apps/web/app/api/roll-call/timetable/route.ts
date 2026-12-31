import { uuidSchema } from '@nawba/shared';
import { z } from 'zod';
import { proxyMutation } from '@/lib/proxy';

const timetableSchema = z.object({
  branchId: uuidSchema,
  shiftId: uuidSchema,
  departmentId: uuidSchema.optional(),
});

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/roll-call/timetable',
    'POST',
    timetableSchema,
    (messages) => messages.errors.generic,
    201,
  );
}
