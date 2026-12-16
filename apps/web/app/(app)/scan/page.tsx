import { NfcPanel } from '@/components/nfc-panel';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { getI18n } from '@/lib/i18n/server';
import { requireUser } from '@/lib/session';
import { ScanPanel } from './scan-panel';

export default async function ScanPage() {
  const user = await requireUser();
  const { messages } = await getI18n();
  const t = messages.qr;

  return (
    <div className="stack">
      <PageHeader
        className="scan-header"
        eyebrow={t.eyebrow}
        title={t.scanTitle}
        description={t.scanHint}
      />

      {!user.employeeId ? (
        <EmptyState
          title={messages.me.notLinkedTitle}
          hint={messages.me.notLinkedHint}
        />
      ) : (
        <Panel>
          <NfcPanel />
          <ScanPanel />
        </Panel>
      )}
    </div>
  );
}
