import type {
  PagedResult,
  QrCodeDto,
  QrScanDto,
  QrScanResult,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { ShieldCheck } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import type { Locale, Messages } from '@/lib/i18n/types';
import { canManageQr } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import {
  QR_RESULT_VALUES,
  QrBranchGrid,
  QrScanHistoryPanel,
  QrStatsGrid,
} from './qr-panels';

const PAGE_SIZE = 20;

type QrPageSearchParams = {
  result?: string;
  branchId?: string;
  search?: string;
  page?: string;
};

function readString(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}

function readPage(value: string | string[] | undefined): number {
  const parsed = Number(readString(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function emptyScans(page: number): PagedResult<QrScanDto> {
  return { items: [], total: 0, page, pageSize: PAGE_SIZE };
}

/** Loads QR codes and the filtered scan history for the requested page. */
async function loadQrPageData(
  token: string | undefined,
  params: QrPageSearchParams,
) {
  const page = readPage(params.page);
  const branchId = readString(params.branchId);
  const search = readString(params.search);
  const resultParam = readString(params.result);
  const result: QrScanResult | '' = QR_RESULT_VALUES.includes(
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
    apiFetch<QrCodeDto[]>('/api/qr-codes', {}, token).catch(() => null),
    apiFetch<PagedResult<QrScanDto>>(
      `/api/qr-scans?${scanQuery.toString()}`,
      {},
      token,
    ).catch(() => emptyScans(page)),
  ]);

  const branchOptions = Array.from(
    new Map((codes ?? []).map((c) => [c.branchId, c.branchName])).entries(),
  ).map(([id, name]) => ({ id, name }));

  return { page, branchId, search, result, codes, scans, branchOptions };
}

/** QR administration panels and stats for the loaded data. */
function QrPageContent({
  codes,
  scans,
  branchOptions,
  filters,
  user,
  locale,
  messages,
  t,
}: {
  codes: QrCodeDto[] | null;
  scans: PagedResult<QrScanDto>;
  branchOptions: Array<{ id: string; name: string }>;
  filters: { branchId: string; result: QrScanResult | ''; search: string };
  user: Awaited<ReturnType<typeof requireUser>>;
  locale: Locale;
  messages: Messages;
  t: Messages['qr'];
}) {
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
          <QrStatsGrid
            codes={codes}
            totalScans={scans.total}
            messages={messages}
          />
          <div className="qr-security-note">
            <ShieldCheck size={18} aria-hidden="true" />
            <p>{t.securityNote}</p>
          </div>
          <QrBranchGrid
            codes={codes}
            timezone={user.timezone}
            locale={locale}
            messages={messages}
          />
        </>
      )}
      <QrScanHistoryPanel
        scans={scans}
        branchOptions={branchOptions}
        filters={filters}
        timezone={user.timezone}
        locale={locale}
        messages={messages}
      />
    </div>
  );
}

/** Branch QR administration and scan audit history page. */
export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<QrPageSearchParams>;
}) {
  const user = await requireUser();
  if (!canManageQr(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const data = await loadQrPageData(token, await searchParams);

  return (
    <QrPageContent
      codes={data.codes}
      scans={data.scans}
      branchOptions={data.branchOptions}
      filters={{
        branchId: data.branchId,
        result: data.result,
        search: data.search,
      }}
      user={user}
      locale={locale}
      messages={messages}
      t={messages.qr}
    />
  );
}
