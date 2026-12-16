import { actionPost } from '@/lib/proxy';

export const POST = actionPost(
  'branchId',
  (branchId) => `/api/qr-codes/${branchId}/refresh`,
  (messages) => messages.qr.actionError,
);
