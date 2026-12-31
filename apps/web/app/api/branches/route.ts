import { createBranchSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/branches',
    'POST',
    createBranchSchema,
    (messages) => messages.branches.createError,
    201,
  );
}
