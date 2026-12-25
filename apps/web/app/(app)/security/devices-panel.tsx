'use client';

import type { DeviceSessionDto } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import type { SecurityCopy } from './copy';
import { securityRequest } from './request';

export function DevicesPanel({
  sessions,
  locale,
  timeZone,
  t,
}: {
  sessions: DeviceSessionDto[];
  locale: Locale;
  timeZone: string;
  t: SecurityCopy;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const format = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  });

  async function revoke(path: string) {
    if (pending) return;
    setPending(path);
    setError(null);
    const result = await securityRequest(path, 'DELETE');
    setPending(null);
    if ('failure' in result) setError(t[result.failure]);
    router.refresh();
  }

  return (
    <Panel>
      <PanelHeader
        title={t.devices}
        actions={
          sessions.some((session) => !session.current) ? (
            <Button
              variant="danger"
              size="sm"
              loading={pending === 'sessions'}
              onClick={() => revoke('sessions')}
            >
              {t.revokeOthers}
            </Button>
          ) : null
        }
      />
      <PanelBody>
        <FormFeedback error={error} />
        <ul className="security-devices">
          {sessions.map((session) => (
            <li key={session.id}>
              <div>
                <strong>
                  <bdi>{session.device === '-' ? t.unknown : session.device}</bdi>
                </strong>
                <p className="security-muted">
                  {t.since} {format.format(new Date(session.createdAt))}
                </p>
                <p className="security-muted">
                  {t.seen} : {format.format(new Date(session.lastSeenAt))}
                </p>
              </div>
              {session.current ? (
                <Badge tone="success">{t.current}</Badge>
              ) : (
                <Button
                  size="sm"
                  loading={pending === `sessions/${session.id}`}
                  onClick={() => revoke(`sessions/${session.id}`)}
                >
                  {t.revoke}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </PanelBody>
    </Panel>
  );
}
