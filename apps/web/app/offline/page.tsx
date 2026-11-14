import { Globe2, RefreshCw } from '@/components/icons';
import { ButtonLink } from '@/components/ui/button-link';
import { IconChip } from '@/components/ui/icon-chip';
import { Panel } from '@/components/ui/panel';
import { getI18n } from '@/lib/i18n/server';

export default async function OfflinePage() {
  const { messages } = await getI18n();
  const t = messages.offline;

  return (
    <main className="offline-page">
      <Panel className="offline-card">
        <IconChip tone="brand">
          <Globe2 size={22} aria-hidden="true" />
        </IconChip>
        <p className="ui-eyebrow">{messages.common.appName}</p>
        <h1>{t.pageTitle}</h1>
        <p className="muted">{t.pageHint}</p>
        <ButtonLink
          href="/"
          variant="primary"
          leadingIcon={
            <RefreshCw size={16} aria-hidden="true" />
          }
        >
          {t.retry}
        </ButtonLink>
      </Panel>
    </main>
  );
}
