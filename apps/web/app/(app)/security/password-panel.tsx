'use client';

import type { PasswordCopy } from '@/components/password/copy';
import { PasswordForm, postPassword } from '@/components/password/password-form';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';

/** Changing it signs every device out, this one included. */
export function PasswordPanel({ t }: { t: PasswordCopy }) {
  return (
    <Panel>
      <PanelHeader title={t.title} />
      <PanelBody>
        <PasswordForm
          askCurrent
          refused={t.refused}
          send={(newPassword, currentPassword) =>
            postPassword('/api/auth/password', { currentPassword, newPassword })
          }
          onDone={() => window.location.assign('/login')}
          t={t}
        />
      </PanelBody>
    </Panel>
  );
}
