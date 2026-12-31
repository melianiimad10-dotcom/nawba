import { proxyJson } from '@/lib/proxy';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyJson(
    request,
    `/api/auth/security/sessions/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    'Failed',
  );
}
