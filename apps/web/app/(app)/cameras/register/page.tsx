import { cameraAccessQuerySchema, type CameraAccessPage } from '@nawba/shared';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canWatchCameras } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { cameraCopy } from '../copy';
import { AccessTable } from './access-table';
import '../records.css';

/** Who watched which camera, when and why. Employees see the role, not the name. */
export default async function CameraRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [user, token, { locale, messages }, query] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
    searchParams,
  ]);
  const t = cameraCopy[locale];
  const watches = canWatchCameras(user);
  const page = cameraAccessQuerySchema.safeParse(query).data?.page ?? 1;
  const attached = watches || Boolean(user.branchId ?? user.employeeId);
  const path = watches ? '/api/cameras/accesses' : '/api/cameras/accesses/my-branch';
  const accesses = attached
    ? await apiFetch<CameraAccessPage>(`${path}?page=${page}`, {}, token).catch(
        () => null,
      )
    : null;
  return (
    <div className="stack">
      <PageHeader
        title={t.register.title}
        actions={watches ? <ButtonLink href="/cameras">{t.wall.wall}</ButtonLink> : null}
      />
      <div className="cam-explain">
        <p>{watches ? t.register.managerHint : t.register.employeeHint}</p>
        <p>{t.register.neverRecorded}</p>
      </div>
      {accesses?.total ? (
        <AccessTable
          accesses={accesses}
          timeZone={user.timezone}
          roles={messages.roles}
          named={watches}
          t={t}
        />
      ) : accesses ? (
        <Panel>
          <EmptyState title={t.register.empty} hint={t.register.emptyHint} />
        </Panel>
      ) : (
        <p className="alert alert-danger" role="alert">
          {attached ? t.register.loadError : t.register.noBranch}
        </p>
      )}
    </div>
  );
}
