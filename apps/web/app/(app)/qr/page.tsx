import type {
  PagedResult,
  QrCodeDto,
  QrScanDto,
  QrScanResult,
} from '@workforce/shared';
import { redirect } from 'next/navigation';
import {
  AlertCircle,
  Clock3,
  QrCode,
  ScanLine,
  ShieldCheck,
} from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { StatCard } from '@/components/ui/stat-card';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canManageQr } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { QrCodeActions } from './qr-code-actions';
import { QrLinkActions } from './qr-link-actions';

const PAGE_SIZE = 20;

const RESULT_VALUES: QrScanResult[] = [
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

function readString(
  value: string | string[] | undefined,
): string {
  return typeof value === 'string' ? value : '';
}

function readPage(
  value: string | string[] | undefined,
): number {
  const parsed = Number(readString(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function resultTone(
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

function emptyScans(page: number): PagedResult<QrScanDto> {
  return { items: [], total: 0, page, pageSize: PAGE_SIZE };
}

export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<{
    result?: string;
    branchId?: string;
    search?: string;
    page?: string;
  }>;
}) {
  const user = await requireUser();

  if (!canManageQr(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.qr;
  const params = await searchParams;
  const page = readPage(params.page);
  const branchId = readString(params.branchId);
  const search = readString(params.search);
  const resultParam = readString(params.result);
  const result = RESULT_VALUES.includes(
    resultParam as QrScanResult,
  )
    ? (resultParam as QrScanResult)
    : '';

  const scanQuery = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
  });

  if (branchId) scanQuery.set('branchId', branchId);
  if (result) scanQuery.set('result', result);
  if (search) scanQuery.set('search', search);

  const [codes, scans] = await Promise.all([
    apiFetch<QrCodeDto[]>('/api/qr-codes', {}, token).catch(
      () => null,
    ),
    apiFetch<PagedResult<QrScanDto>>(
      `/api/qr-scans?${scanQuery.toString()}`,
      {},
      token,
    ).catch(() => emptyScans(page)),
  ]);

  const activeCodes =
    codes?.filter((code) => code.status === 'active').length ??
    0;
  const disabledCodes =
    codes?.filter((code) => code.status === 'disabled').length ??
    0;
  const now = Date.now();
  const expiringSoon =
    codes?.filter((code) => {
      if (code.status !== 'active' || !code.tokenExpiresAt) {
        return false;
      }
      const expires = new Date(code.tokenExpiresAt).getTime();
      return expires > now && expires - now <= 60 * 60 * 1000;
    }).length ?? 0;

  const pages = Math.max(
    1,
    Math.ceil(scans.total / Math.max(scans.pageSize, 1)),
  );

  const branchOptions = Array.from(
    new Map(
      (codes ?? []).map((code) => [
        code.branchId,
        code.branchName,
      ]),
    ).entries(),
  ).map(([id, name]) => ({ id, name }));

  const paginationParams = new URLSearchParams();
  if (branchId) paginationParams.set('branchId', branchId);
  if (result) paginationParams.set('result', result);
  if (search) paginationParams.set('search', search);

  function pageHref(next: number): string {
    const query = new URLSearchParams(paginationParams);
    query.set('page', String(next));
    return `/qr?${query.toString()}`;
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={t.subtitle}
        meta={
          codes ? (
            <Badge tone="brand" dot>
              {interpolate(messages.common.branchesCount, {
                count: codes.length,
              })}
            </Badge>
          ) : undefined
        }
      />

      {codes === null ? (
        <div className="alert alert-danger" role="alert">
          {t.loadError}
        </div>
      ) : (
        <>
          <section className="qr-stats" aria-label={t.title}>
            <StatCard
              label={t.activeCodes}
              value={activeCodes}
              tone="brand"
              icon={<QrCode size={20} aria-hidden="true" />}
            />
            <StatCard
              label={t.disabledCodes}
              value={disabledCodes}
              tone="danger"
              icon={
                <AlertCircle size={20} aria-hidden="true" />
              }
            />
            <StatCard
              label={t.expiringSoon}
              value={expiringSoon}
              tone="warning"
              icon={<Clock3 size={20} aria-hidden="true" />}
            />
            <StatCard
              label={t.totalScans}
              value={scans.total}
              tone="neutral"
              icon={<ScanLine size={20} aria-hidden="true" />}
            />
          </section>

          <div className="qr-security-note">
            <ShieldCheck size={18} aria-hidden="true" />
            <p>{t.securityNote}</p>
          </div>

          {codes.length === 0 ? (
            <EmptyState
              icon={<QrCode size={22} aria-hidden="true" />}
              title={t.noActiveToken}
            />
          ) : (
            <section
              className="qr-branch-grid"
              aria-label={t.title}
            >
              {codes.map((code) => {
                const hasCode =
                  code.status === 'active' && Boolean(code.svg);

                return (
                  <article
                    className="qr-branch-card"
                    key={code.branchId}
                  >
                    <div className="qr-branch-head">
                      <div>
                        <p className="qr-branch-kicker">
                          {t.branch}
                        </p>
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
                      <Badge
                        tone={
                          code.status === 'active'
                            ? 'success'
                            : 'danger'
                        }
                        dot
                      >
                        {code.status === 'active'
                          ? t.active
                          : t.disabled}
                      </Badge>
                    </div>

                    <div className="qr-branch-body">
                      <div
                        className={`qr-code-frame${
                          hasCode ? '' : ' is-empty'
                        }`}
                      >
                        {hasCode && code.svg ? (
                          <img
                            className="qr-image"
                            alt={interpolate(t.svgAlt, {
                              branch: code.branchName,
                            })}
                            src={`data:image/svg+xml;utf8,${encodeURIComponent(
                              code.svg,
                            )}`}
                            width={220}
                            height={220}
                          />
                        ) : (
                          <div className="qr-code-empty">
                            <QrCode
                              size={28}
                              aria-hidden="true"
                            />
                            <p>{t.noActiveToken}</p>
                          </div>
                        )}
                      </div>

                      <div className="qr-branch-details">
                        <p className="qr-code-hint">
                          {t.codeHint}
                        </p>

                        {code.scanUrl ? (
                          <ButtonLink
                            href={code.scanUrl}
                            variant="secondary"
                            size="sm"
                          >
                            {t.scanUrl}
                          </ButtonLink>
                        ) : null}

                        <QrLinkActions
                          scanUrl={code.scanUrl}
                          svg={code.svg}
                          fileName={`qr-${code.branchId}.svg`}
                        />

                        <div className="qr-branch-actions">
                          <QrCodeActions
                            branchId={code.branchId}
                            status={code.status}
                          />
                        </div>

                        <p className="qr-updated">
                          {t.lastUpdated}:{' '}
                          {formatDateTime(
                            code.updatedAt,
                            user.timezone,
                            locale,
                          )}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      <Panel>
        <PanelHeader
          title={t.scanHistory}
          description={t.scanHistoryHint}
          actions={<Badge tone="neutral">{scans.total}</Badge>}
        />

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

        {scans.items.length === 0 ? (
          <EmptyState
            icon={<ScanLine size={22} aria-hidden="true" />}
            title={t.emptyScans}
          />
        ) : (
          <TableWrap>
            <Table>
              <caption className="sr-only">
                {t.scanHistory}
              </caption>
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
                {scans.items.map((scan) => (
                  <tr key={scan.id}>
                    <td>
                      <div className="qr-scan-employee">
                        <span className="person-name">
                          {scan.employeeName}
                        </span>
                        <span className="person-meta">
                          <bdi>{scan.employeeNumber}</bdi>
                        </span>
                      </div>
                    </td>
                    <td>
                      {scan.branchName ??
                        messages.common.notAvailable}
                    </td>
                    <td>
                      {scan.action
                        ? t.actions[scan.action]
                        : messages.common.notAvailable}
                    </td>
                    <td>
                      <Badge
                        tone={resultTone(scan.result)}
                        dot
                      >
                        {t.results[scan.result]}
                      </Badge>
                    </td>
                    <td>
                      {scan.reason ??
                        messages.common.notAvailable}
                    </td>
                    <td>
                      {formatDateTime(
                        scan.occurredAt,
                        user.timezone,
                        locale,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}

        {pages > 1 ? (
          <div className="qr-pagination">
            <p>
              {interpolate(t.pageOf, {
                page: String(scans.page),
                pages: String(pages),
              })}
            </p>
            <div className="form-actions">
              {scans.page > 1 ? (
                <ButtonLink
                  href={pageHref(scans.page - 1)}
                  variant="secondary"
                  size="sm"
                >
                  {t.previousPage}
                </ButtonLink>
              ) : null}
              {scans.page < pages ? (
                <ButtonLink
                  href={pageHref(scans.page + 1)}
                  variant="secondary"
                  size="sm"
                >
                  {t.nextPage}
                </ButtonLink>
              ) : null}
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
