import { QrCode } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import type { Messages } from '@/lib/i18n/messages';
import type {
  AuthenticatedUser,
  PagedResult,
  QrCodeDto,
  QrScanDto,
  QrScanResult,
} from '@workforce/shared';
import { QrCodeActions } from './qr-code-actions';
import { QrLinkActions } from './qr-link-actions';

export const PAGE_SIZE = 20;

export const RESULT_VALUES: QrScanResult[] = [
  'success',
  'expired',
  'replayed',
  'disabled',
  'wrong_branch',
  'invalid_token',
  'duplicate',
  'invalid_sequence',
  'off_shift',
  'employee_inactive',
];

export function readString(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}

export function readPage(value: string | string[] | undefined): number {
  const parsed = Number(readString(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function resultTone(
  result: QrScanResult,
): 'success' | 'warning' | 'danger' {
  if (result === 'success') return 'success';
  if (
    result === 'expired' ||
    result === 'replayed' ||
    result === 'duplicate' ||
    result === 'off_shift'
  ) {
    return 'warning';
  }
  return 'danger';
}

export function emptyScans(page: number): PagedResult<QrScanDto> {
  return { items: [], total: 0, page, pageSize: PAGE_SIZE };
}

export /** Qr History Filters: presentation separated from page state and data loading. */
function QrHistoryFilters({
  t,
  result,
  branchId,
  branchOptions,
  search,
  messages,
}: {
  t: Messages['qr'];
  result: string;
  branchId: string;
  branchOptions: { id: string; name: string }[];
  search: string;
  messages: Messages;
}) {
  return (
    <form method="get" className="qr-filter-bar">
      <label className="field">
        <span>{t.result}</span>
        <select name="result" defaultValue={result}>
          <option value="">{t.allResults}</option>
          {RESULT_VALUES.map((value) => (
            <option key={value} value={value}>
              {t.results[value]}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>{t.branch}</span>
        <select name="branchId" defaultValue={branchId}>
          <option value="">{t.allBranches}</option>
          {branchOptions.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>{t.employee}</span>
        <input
          name="search"
          defaultValue={search}
          placeholder={t.searchPlaceholder}
        />
      </label>

      <div className="form-actions">
        <Button type="submit" variant="primary" size="sm">
          {messages.common.show}
        </Button>
        <ButtonLink href="/qr" variant="secondary" size="sm">
          {t.resetFilters}
        </ButtonLink>
      </div>
    </form>
  );
}

export /** Branch Qr Card: presentation separated from page state and data loading. */
function BranchQrCard({
  code,
  t,
  user,
  locale,
  hasCode,
}: {
  code: QrCodeDto;
  t: Messages['qr'];
  user: AuthenticatedUser;
  locale: Locale;
  hasCode: boolean;
}) {
  return (
    <article className="qr-branch-card" key={code.branchId}>
      <div className="qr-branch-head">
        <div>
          <p className="qr-branch-kicker">{t.branch}</p>
          <h2>{code.branchName}</h2>
          <p className="muted">
            {code.tokenExpiresAt
              ? `${t.tokenExpires}: ${formatDateTime(
                  code.tokenExpiresAt,
                  user.timezone,
                  locale,
                )}`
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
              alt={interpolate(t.svgAlt, {
                branch: code.branchName,
              })}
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

          <div className="qr-branch-actions">
            <QrCodeActions branchId={code.branchId} status={code.status} />
          </div>

          <p className="qr-updated">
            {t.lastUpdated}:{' '}
            {formatDateTime(code.updatedAt, user.timezone, locale)}
          </p>
        </div>
      </div>
    </article>
  );
}
