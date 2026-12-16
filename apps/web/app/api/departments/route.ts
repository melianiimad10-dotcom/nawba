import { createDepartmentSchema } from '@nawba/shared';
import { collectionGet, proxyMutation } from '@/lib/proxy';

export const GET = collectionGet('/api/departments', (messages) => messages.branches.departmentLoadError);

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/departments',
    'POST',
    createDepartmentSchema,
    (messages) => messages.branches.departmentCreateError,
    201,
  );
}
