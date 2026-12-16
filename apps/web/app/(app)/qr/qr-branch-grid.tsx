import { NfcPanel } from '@/components/nfc-panel';
import type { QrCodeDto } from '@nawba/shared';
import { QrCode } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale, Messages } from '@/lib/i18n/types';
import { QrCodeActions } from './qr-code-actions';
import { QrLinkActions } from './qr-link-actions';

/** Renders the responsive grid of branch QR code cards with refresh/disable controls. */
export function QrBranchGrid({
  codes,
  timezone,
  locale,
  messages,
}: {
  codes: QrCodeDto[];
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.qr;
  if (codes.length === 0) {
    return (
      <EmptyState
        icon={<QrCode size={22} aria-hidden="true" />}
        title={t.noActiveToken}
      />
    );
  }
  return (
    <section className="qr-branch-grid" aria-label={t.title}>
      {codes.map((code) => (
        <QrBranchCard
          key={code.branchId}
          code={code}
          timezone={timezone}
          locale={locale}
          messages={messages}
        />
      ))}
    </section>
  );
}

function QrBranchCard({
  code,
  timezone,
  locale,
  messages,
}: {
  code: QrCodeDto;
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.qr;
  const hasCode = code.status === 'active' && Boolean(code.svg);
  const altText = interpolate(t.svgAlt, { branch: code.branchName });
  return (
    <article className="qr-branch-card">
      <div className="qr-branch-head">
        <div>
          <p className="qr-branch-kicker">{t.branch}</p>
          <h2>{code.branchName}</h2>
          <p className="muted">
            {code.tokenExpiresAt
              ? `${t.tokenExpires}: ${formatDateTime(code.tokenExpiresAt, timezone, locale)}`
              : t.noActiveToken}
          </p>
        </div>
        <Badge tone={code.status === 'active' ? 'success' : 'danger'} dot>
          {code.status === 'active' ? t.active : t.disabled}
        </Badge>
      </div>
      <div className="qr-branch-body">
        <div className={`qr-code-frame${hasCode ? '' : ' is-empty'}`}>
          {hasCode && code.svg ? (
            <img
              className="qr-image"
              alt={altText}
              src={`data:image/svg+xml;utf8,${encodeURIComponent(code.svg)}`}
              width={220}
              height={220}
            />
          ) : (
            <div className="qr-code-empty">
              <QrCode size={28} aria-hidden="true" />
              <p>{t.noActiveToken}</p>
            </div>
          )}
        </div>
        <div className="qr-branch-details">
          <p className="qr-code-hint">{t.codeHint}</p>
          {code.scanUrl ? (
            <ButtonLink href={code.scanUrl} variant="secondary" size="sm">
              {t.scanUrl}
            </ButtonLink>
          ) : null}
          <QrLinkActions
            scanUrl={code.scanUrl}
            svg={code.svg}
            fileName={`qr-${code.branchId}.svg`}
          />
          <NfcPanel branchId={code.branchId} />
          <div className="qr-branch-actions">
            <QrCodeActions branchId={code.branchId} status={code.status} />
          </div>
          <p className="qr-updated">
            {t.lastUpdated}: {formatDateTime(code.updatedAt, timezone, locale)}
          </p>
        </div>
      </div>
    </article>
  );
}
