import { redirect } from 'next/navigation';
import { isEmployeeOnly } from '@/lib/roles';
import { requireUser } from '@/lib/session';

export default async function RootPage() {
  const user = await requireUser();
  redirect(isEmployeeOnly(user) ? '/me' : '/dashboard');
}
