import type { AccountSecurityDto } from '@nawba/shared';
import { passwordCopy } from '@/components/password/copy';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { getSessionToken, requireUser } from '@/lib/session';
import { securityCopy } from './copy';
import { DevicesPanel } from './devices-panel';
import { MfaPanel } from './mfa-panel';
import { PasswordPanel } from './password-panel';
import './security.css';

/** Second factor and signed-in devices of the current account. */
export default async function SecurityPage() {
  const [user, token, { locale }] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
  ]);
  const t = securityCopy[locale];
  const security = await apiFetch<AccountSecurityDto>(
    '/api/auth/security',
    {},
    token,
  ).catch(() => null);
  return (
    <div className="stack">
      <PageHeader title={t.title} />
      {security ? (
        <>
          <MfaPanel
            enabled={security.mfaEnabledAt !== null}
            codesLeft={security.recoveryCodesLeft}
            t={t}
          />
          <PasswordPanel t={passwordCopy[locale]} />
          <DevicesPanel
            sessions={security.sessions}
            locale={locale}
            timeZone={user.timezone}
            t={t}
          />
        </>
      ) : (
        <p className="alert alert-danger" role="alert">
          {t.loadError}
        </p>
      )}
    </div>
  );
}
