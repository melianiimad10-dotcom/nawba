export type QrCodeStatus = 'active' | 'disabled';

export type QrScanAction = 'check_in' | 'check_out';

export type QrScanResult =
  | 'success'
  | 'expired'
  | 'replayed'
  | 'disabled'
  | 'wrong_branch'
  | 'invalid_token'
  | 'duplicate'
  | 'invalid_sequence'
  | 'off_shift'
  | 'employee_inactive';

/**
 * Admin-facing QR record. `token` is the current signed token and is only
 * returned for active, unexpired codes. Historical records never include
 * signed token values.
 */
export interface QrCodeDto {
  id: string | null;
  organizationId: string;
  branchId: string;
  branchName: string;
  status: QrCodeStatus;
  token: string | null;
  tokenExpiresAt: string | null;
  scanUrl: string | null;
  svg: string | null;
  updatedAt: string;
}

/** Authenticated scan result returned to the scanning employee. */
export interface QrScanResponse {
  scanId: string;
  result: QrScanResult;
  action: QrScanAction | null;
  eventId: string | null;
  occurredAt: string;
  reconciled: boolean;
}

/** Admin scan-history row. Never contains a signed token value. */
export interface QrScanDto {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  branchId: string | null;
  branchName: string | null;
  action: QrScanAction | null;
  result: QrScanResult;
  reason: string | null;
  eventId: string | null;
  occurredAt: string;
}
