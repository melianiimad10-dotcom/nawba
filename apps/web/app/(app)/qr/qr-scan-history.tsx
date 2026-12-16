import { BranchOptions } from '@/components/ui/branch-options';
import type {
  PagedResult,
  QrScanDto,
  QrScanResult,
} from '@nawba/shared';
import { ScanLine } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale, Messages } from '@/lib/i18n/types';

/** All supported QR scan outcome values displayed in the history filter. */
export const QR_RESULT_VALUES: QrScanResult[] = [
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

function resultTone(result: QrScanResult): 'success' | 'warning' | 'danger' {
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

/** Renders filter controls, scan audit table, and pagination links for QR scans. */
export function QrScanHistoryPanel({
  scans,
  branchOptions,
  filters,
  timezone,
  locale,
  messages,
}: {
  scans: PagedResult<QrScanDto>;
  branchOptions: Array<{ id: string; name: string }>;
  filters: { branchId: string; result: QrScanResult | ''; search: string };
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.qr;
  const pages = Math.max(
    1,
    Math.ceil(scans.total / Math.max(scans.pageSize, 1)),
  );
  const pageHref = (next: number) => {
    const query = new URLSearchParams();
    if (filters.branchId) query.set('branchId', filters.branchId);
    if (filters.result) query.set('result', filters.result);
    if (filters.search) query.set('search', filters.search);
    query.set('page', String(next));
    return `/qr?${query.toString()}`;
  };

  return (
    <Panel>
      <PanelHeader
        title={t.scanHistory}
        description={t.scanHistoryHint}
        actions={<Badge tone="neutral">{scans.total}</Badge>}
      />
      <QrScanFilterBar
        branchOptions={branchOptions}
        filters={filters}
        messages={messages}
      />
      <QrScanTable
        scans={scans.items}
        timezone={timezone}
        locale={locale}
        messages={messages}
      />
      {pages > 1 ? (
        <QrPagination
          page={scans.page}
          pages={pages}
          href={pageHref}
          messages={messages}
        />
      ) : null}
    </Panel>
  );
}

function QrPagination({
  page,
  pages,
  href,
  messages,
}: {
  page: number;
  pages: number;
  href: (next: number) => string;
  messages: Messages;
}) {
  const t = messages.qr;
  return (
    <div className="qr-pagination">
      <p>
        {interpolate(t.pageOf, {
          page: String(page),
          pages: String(pages),
        })}
      </p>
      <div className="form-actions">
        {page > 1 ? (
          <ButtonLink href={href(page - 1)} variant="secondary" size="sm">
            {t.previousPage}
          </ButtonLink>
        ) : null}
        {page < pages ? (
          <ButtonLink href={href(page + 1)} variant="secondary" size="sm">
            {t.nextPage}
          </ButtonLink>
        ) : null}
      </div>
    </div>
  );
}

function QrScanFilterBar({
  branchOptions,
  filters,
  messages,
}: {
  branchOptions: Array<{ id: string; name: string }>;
  filters: { branchId: string; result: QrScanResult | ''; search: string };
  messages: Messages;
}) {
  const t = messages.qr;
  return (
    <form method="get" className="qr-filter-bar">
      <label className="field">
        <span>{t.result}</span>
        <select name="result" defaultValue={filters.result}>
          <option value="">{t.allResults}</option>
          {QR_RESULT_VALUES.map((value) => (
            <option key={value} value={value}>
              {t.results[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t.branch}</span>
        <select name="branchId" defaultValue={filters.branchId}>
          <option value="">{t.allBranches}</option>
          <BranchOptions branches={branchOptions} />
        </select>
      </label>
      <label className="field">
        <span>{t.employee}</span>
        <input
          name="search"
          defaultValue={filters.search}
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

function QrScanTable({
  scans,
  timezone,
  locale,
  messages,
}: {
  scans: QrScanDto[];
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.qr;
  if (scans.length === 0) {
    return (
      <EmptyState
        icon={<ScanLine size={22} aria-hidden="true" />}
        title={t.emptyScans}
      />
    );
  }
  return (
    <TableWrap>
      <Table>
        <caption className="sr-only">{t.scanHistory}</caption>
        <thead>
          <tr>
            <th scope="col">{t.employee}</th>
            <th scope="col">{t.branch}</th>
            <th scope="col">{t.action}</th>
            <th scope="col">{t.result}</th>
            <th scope="col">{t.reason}</th>
            <th scope="col">{t.occurredAt}</th>
          </tr>
        </thead>
        <tbody>
          {scans.map((scan) => (
            <tr key={scan.id}>
              <td>
                <div className="qr-scan-employee">
                  <span className="person-name">{scan.employeeName}</span>
                  <span className="person-meta">
                    <bdi>{scan.employeeNumber}</bdi>
                  </span>
                </div>
              </td>
              <td>{scan.branchName ?? messages.common.notAvailable}</td>
              <td>
                {scan.action
                  ? t.actions[scan.action]
                  : messages.common.notAvailable}
              </td>
              <td>
                <Badge tone={resultTone(scan.result)} dot>
                  {t.results[scan.result]}
                </Badge>
              </td>
              <td>{scan.reason ?? messages.common.notAvailable}</td>
              <td>{formatDateTime(scan.occurredAt, timezone, locale)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}
