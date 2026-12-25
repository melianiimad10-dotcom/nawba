import {
  fileViewsQuerySchema,
  type EmployeeFileViewPage,
  type FileViewPage,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { hasAnyRole } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { fileViewsCopy } from './copy';
import { apiPath, chooseRegister } from './model';
import { RegisterTable } from './register-table';
import { ScopeNotes } from './scope-notes';
import './file-views.css';

/** Who opened my file. Administrators may add ?employee= for an inquiry. */
export default async function FileViewsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; employee?: string }>;
}) {
  const [user, token, { locale, messages }, query] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
    searchParams,
  ]);
  const administrator = hasAnyRole(user, ['super_admin', 'company_admin']);
  const register = chooseRegister(user, administrator, query.employee);
  if (!register) redirect('/dashboard');
  const t = fileViewsCopy[locale];
  const page = fileViewsQuerySchema.safeParse(query).data?.page ?? 1;
  const views = await apiFetch<FileViewPage & Partial<EmployeeFileViewPage>>(
    apiPath(register, page),
    {},
    token,
  ).catch(() => null);
  const inquiry = register.kind === 'inquiry';
  return (
    <div className="stack">
      <PageHeader
        title={
          inquiry
            ? interpolate(t.inquiryTitle, { name: views?.employee?.fullName ?? '—' })
            : t.title
        }
        description={inquiry ? t.inquiryIntro : t.intro}
        actions={inquiry ? <ButtonLink href="/employees">{t.back}</ButtonLink> : null}
      />
      {views?.total ? (
        <RegisterTable
          views={views}
          register={register}
          timeZone={user.timezone}
          locale={locale}
          roles={messages.roles}
          t={t}
        />
      ) : views ? (
        <Panel>
          <EmptyState title={t.empty} hint={t.emptyHint} />
        </Panel>
      ) : (
        <p className="alert alert-danger" role="alert">
          {t.load}
        </p>
      )}
      <ScopeNotes t={t} />
    </div>
  );
}
