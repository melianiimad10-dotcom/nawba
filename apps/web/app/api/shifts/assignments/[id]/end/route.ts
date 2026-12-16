import { actionPost } from '@/lib/proxy';

export const POST = actionPost(
  'id',
  (id) => `/api/shifts/assignments/${id}/end`,
  (messages) => messages.shifts.endError,
);
