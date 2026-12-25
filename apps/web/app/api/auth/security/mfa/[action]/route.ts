import { mfaDisableSchema, mfaEnableSchema, mfaSetupSchema } from '@nawba/shared';
import { NextResponse } from 'next/server';
import { proxyJson } from '@/lib/proxy';

const SCHEMAS = {
  setup: mfaSetupSchema,
  enable: mfaEnableSchema,
  disable: mfaDisableSchema,
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  if (!Object.hasOwn(SCHEMAS, action)) {
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  }
  const schema = SCHEMAS[action as keyof typeof SCHEMAS];
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: 'Invalid' }, { status: 400 });
  }
  return proxyJson(
    request,
    `/api/auth/security/mfa/${action}`,
    { method: 'POST', body: JSON.stringify(parsed.data) },
    'Failed',
  );
}
