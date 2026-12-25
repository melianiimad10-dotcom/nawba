import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  ledgerProofsQuerySchema,
  ledgerReceiptSchema,
  type LedgerProofsQuery,
  type LedgerReceipt,
} from '@nawba/shared';
import {
  ADMIN_ROLES,
  ALL_ROLES,
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { ValidBody, ValidQuery } from '../common/pipes/request-params';
import { LedgerService } from './ledger.service';

/** Roles that already see the whole organization's attendance. */
const LEDGER_AUDIT_ROLES = [
  ...ADMIN_ROLES,
  'hr_manager',
  'accountant',
] as const;

@ProtectedController('ledger')
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}

  /**
   * Recompute the caller's organization chain and report every anomaly.
   * GET /api/ledger/verify
   */
  @Get('verify')
  @Roles(...LEDGER_AUDIT_ROLES)
  verify(@CurrentUser() user: AuthUser) {
    return this.ledger.verify(user);
  }

  /**
   * Return a signed snapshot of the chain head, to be stored elsewhere.
   * GET /api/ledger/checkpoint
   */
  @Get('checkpoint')
  @Roles(...LEDGER_AUDIT_ROLES)
  checkpoint(@CurrentUser() user: AuthUser) {
    return this.ledger.checkpoint(user);
  }

  /**
   * List the caller's own entries with their receipts.
   * GET /api/ledger/mine
   */
  @Get('mine')
  @Roles(...ALL_ROLES)
  mine(
    @ValidQuery(ledgerProofsQuerySchema) query: LedgerProofsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ledger.mine(user, query.page);
  }

  /**
   * Check a receipt against the signature key and the live data.
   * POST /api/ledger/check
   */
  @Post('check')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  check(
    @ValidBody(ledgerReceiptSchema) receipt: LedgerReceipt,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ledger.check(receipt, user);
  }
}

/** Public on purpose: a verifier must not need an account. */
@Controller('ledger')
export class LedgerPublicKeyController {
  constructor(private readonly ledger: LedgerService) {}

  /**
   * Return the public key that verifies receipts and checkpoints.
   * GET /api/ledger/public-key
   */
  @Get('public-key')
  publicKey() {
    return this.ledger.publicKey();
  }
}
