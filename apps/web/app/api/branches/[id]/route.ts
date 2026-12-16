import { updateBranchSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const PATCH = mutationById(
  'PATCH',
  updateBranchSchema,
  (id) => `/api/branches/${id}`,
  (messages) => messages.branches.updateError,
);
