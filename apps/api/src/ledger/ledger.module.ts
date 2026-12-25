import { Module } from '@nestjs/common';
import {
  LedgerController,
  LedgerPublicKeyController,
} from './ledger.controller';
import { LedgerService } from './ledger.service';
import { LedgerSigner } from './ledger.signer';

@Module({
  controllers: [LedgerController, LedgerPublicKeyController],
  providers: [LedgerService, LedgerSigner],
  exports: [LedgerSigner],
})
export class LedgerModule {}
